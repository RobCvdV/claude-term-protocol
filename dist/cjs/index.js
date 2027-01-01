"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_IMAGE_FRAME_CHARS = exports.CLAUDIA_BRIDGE_VERSION = exports.claudiaAuthPayload = exports.CLAUDIA_AUTH_CONTEXT = exports.CLAUDIA_LINK_PROTOCOL = exports.CLAUDIA_DEFAULT_PORT = exports.CLAUDIA_APP_ID = exports.clientFrame = exports.promptImage = exports.MAX_IMAGE_CHARS = exports.MAX_PROMPT_IMAGES = exports.AWAKE_WEEK = exports.AWAKE_DAYS = exports.NO_AWAKE_SCHEDULE = exports.awakeSchedule = exports.awakeWindow = exports.assistantInfo = exports.companionSession = exports.sessionStage = exports.sessionTicket = exports.runningWork = exports.sessionDoing = exports.activityState = exports.CONVERSATION_WINDOW = exports.MAX_TURN_CHARS = exports.conversationTurn = exports.promptOutcome = exports.promptDecision = exports.pendingPrompt = exports.questionSpec = exports.questionOption = exports.promptKind = exports.decidingHook = exports.AUTH_CONTEXT = exports.PROTOCOL_VERSION = void 0;
exports.awakeWindowEnd = awakeWindowEnd;
exports.hm = hm;
exports.parseHm = parseHm;
exports.awakeLabel = awakeLabel;
exports.awakeChoices = awakeChoices;
exports.packBytes = packBytes;
exports.unpackBytes = unpackBytes;
exports.parseClientFrame = parseClientFrame;
const zod_1 = require("zod");
/**
 * Everything on the wire between the host and a companion device, defined once.
 * Types are inferred from the schemas so validation and TypeScript cannot drift
 * apart — the previous companion app hand-maintained the same shapes in three
 * places and validated none of them.
 *
 * Deliberately free of app imports so this file can be lifted into its own
 * package when the mobile app arrives.
 */
/** Bumped when a change is not backwards compatible; the host refuses mismatches. */
exports.PROTOCOL_VERSION = 1;
/**
 * Prepended to the bytes a device signs, so a signature made for this protocol
 * cannot be replayed as anything else. Both ends must agree on it exactly, which
 * is why it lives here rather than in either of them.
 *
 * The signed message is `${AUTH_CONTEXT}\n${nonce}\n${deviceId}`.
 */
exports.AUTH_CONTEXT = "claude-term/companion/auth/v1";
/** Which hook is holding a prompt open. The two settings hooks differ in what
 *  they can answer: only PreToolUse's reason reaches the model
 *  (docs/companion-hook-protocol.md). `mod` is claude-term's own Claude Code mod,
 *  which can answer anything and has no time limit. */
exports.decidingHook = zod_1.z.enum(["PermissionRequest", "PreToolUse", "mod"]);
exports.promptKind = zod_1.z.enum(["permission", "question", "plan"]);
exports.questionOption = zod_1.z.object({
    label: zod_1.z.string(),
    description: zod_1.z.string().optional(),
});
exports.questionSpec = zod_1.z.object({
    question: zod_1.z.string(),
    header: zod_1.z.string().optional(),
    options: zod_1.z.array(exports.questionOption),
    multiSelect: zod_1.z.boolean().optional(),
});
/** A prompt the session is blocked on, held open while a device decides. */
exports.pendingPrompt = zod_1.z.object({
    id: zod_1.z.string(),
    tabId: zod_1.z.string(),
    sessionId: zod_1.z.string().nullable(),
    hook: exports.decidingHook,
    kind: exports.promptKind,
    toolName: zod_1.z.string(),
    /** one line naming what is being asked about (the command, the file, …) */
    summary: zod_1.z.string(),
    questions: zod_1.z.array(exports.questionSpec).nullable(),
    plan: zod_1.z.string().nullable(),
    planFilePath: zod_1.z.string().nullable(),
    /** the untouched `tool_input`, for anything the fields above don't cover */
    toolInput: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()),
    /** a rule that would stop this being asked again, when one is safe to offer */
    suggestedRule: zod_1.z.string().nullable(),
    createdAt: zod_1.z.number(),
    /** a permission asked again after its first ask went unanswered for too long;
     *  allow runs the call once, nothing is remembered */
    reasked: zod_1.z.boolean().optional(),
});
exports.promptDecision = zod_1.z.discriminatedUnion("kind", [
    /** approve — the tool runs. `remember` also writes the suggested rule, so
     *  Claude Code stops asking; ignored when the prompt offered none. */
    zod_1.z.object({ kind: zod_1.z.literal("allow"), remember: zod_1.z.boolean().optional() }),
    /** reject. `reason` only reaches the model on a PreToolUse-parked prompt. */
    zod_1.z.object({ kind: zod_1.z.literal("deny"), reason: zod_1.z.string().optional() }),
    /** answer a question, or send plan feedback — `text` reaches the model */
    zod_1.z.object({ kind: zod_1.z.literal("respond"), text: zod_1.z.string() }),
    /** stop holding it; the terminal's own dialog is already on screen */
    zod_1.z.object({ kind: zod_1.z.literal("release") }),
]);
/** Why a prompt stopped being pending — devices use this to retract their card. */
exports.promptOutcome = zod_1.z.enum([
    "answered",
    /** handed back to the terminal, by a device or because none was listening */
    "released",
    /** the user answered in the terminal: the CLI closed the connection */
    "terminal",
    /** the host is shutting down */
    "shutdown",
    /** unanswered too long; a permission comes back as a new, reasked prompt */
    "expired",
]);
/** One content block of one transcript record — see transcript-search.ts. */
exports.conversationTurn = zod_1.z.object({
    role: zod_1.z.enum(["user", "claude", "tool", "thinking"]),
    /** set when the turn is a tool call */
    tool: zod_1.z.string().optional(),
    /** a tool call's main argument, as the terminal shows it: Bash(arg) */
    arg: zod_1.z.string().optional(),
    /** the turn is a tool's output */
    result: zod_1.z.boolean().optional(),
    /** the output of a call that failed */
    error: zod_1.z.boolean().optional(),
    time: zod_1.z.string().nullable(),
    text: zod_1.z.string(),
});
/** A turn longer than this is cut — a phone is not the place to read 200KB. */
exports.MAX_TURN_CHARS = 4_000;
/** How much history a fresh subscription is handed. */
exports.CONVERSATION_WINDOW = 40;
exports.activityState = zod_1.z.enum([
    "starting",
    "busy",
    "idle",
    "needs-attention",
    "ended",
    "exited",
]);
/** What a busy session is doing right now, as its terminal shows it. */
exports.sessionDoing = zod_1.z.object({
    /** the spinner's word ("Tinkering"), or the text drawn in its place */
    word: zod_1.z.string(),
    /** requesting, thinking, responding, tool-input, tool-use — kept open for new ones */
    mode: zod_1.z.string(),
    /** the tool running now, and what it runs on (the command, the file, …) */
    tool: zod_1.z.string().nullable(),
    detail: zod_1.z.string().nullable(),
    /** tool calls finished so far this turn */
    steps: zod_1.z.number(),
});
/** Work that keeps a tab busy outside a turn. */
exports.runningWork = zod_1.z.object({
    /** `shell` is a command running in the tab's own shell; anything else is a
     *  background task a Claude session left running (`shell`, `monitor`,
     *  `subagent`, `workflow`, … as Claude Code names them) — kept open */
    kind: zod_1.z.string(),
    /** the command line, or the task's description */
    label: zod_1.z.string(),
    /** epoch ms it started, when known */
    since: zod_1.z.number().nullable(),
});
/** A ticket a session works on: its key and the tracker's title for it. */
exports.sessionTicket = zod_1.z.object({
    key: zod_1.z.string(),
    title: zod_1.z.string().nullable(),
});
/**
 * Where a tab's work stands, so an assistant can tell which session may take new
 * work (0.18):
 *  - `free`: no session, and its folder holds no unfinished work
 *  - `working`: a turn, a question for you, or a command or task is running
 *  - `unfinished`: uncommitted changes, or commits in no PR and not in the main branch
 *  - `in-review`: its PR is open, not merged yet
 *  - `done`: merged and clean, nothing left; it may be cleared for new work
 *  - `unknown`: not known yet (PR state still being looked up, not a git folder)
 */
exports.sessionStage = zod_1.z.enum(["free", "working", "unfinished", "in-review", "done", "unknown"]);
/** One of the host's tabs, as a phone needs to see it. */
exports.companionSession = zod_1.z.object({
    tabId: zod_1.z.string(),
    sessionId: zod_1.z.string().nullable(),
    /** the folder the tab lives in, for a list row */
    folder: zod_1.z.string(),
    cwd: zod_1.z.string(),
    activity: exports.activityState,
    busySince: zod_1.z.number().nullable(),
    claudeActive: zod_1.z.boolean(),
    branch: zod_1.z.string().nullable(),
    model: zod_1.z.string().nullable(),
    /** ids of prompts this session is currently blocked on */
    pendingPromptIds: zod_1.z.array(zod_1.z.string()),
    /** while a turn runs; absent otherwise, and from hosts older than 0.6 */
    doing: exports.sessionDoing.nullable().optional(),
    /** a shell command or background tasks still running; absent from hosts older than 0.8 */
    running: zod_1.z.array(exports.runningWork).optional(),
    /** the session's name, as every app shows it (0.17; before that the tab's
     *  title); absent from hosts older than 0.9 */
    title: zod_1.z.string().optional(),
    /** the ticket it works on; absent from hosts older than 0.17 */
    ticket: exports.sessionTicket.nullable().optional(),
    /** every folder it works in, its own first; absent from hosts older than 0.17 */
    folders: zod_1.z.array(zod_1.z.string()).optional(),
    /** names it had before, newest first; absent from hosts older than 0.17 */
    aliases: zod_1.z.array(zod_1.z.string()).optional(),
    /** started read-only, so it may share a folder with a writing session (0.17) */
    readOnly: zod_1.z.boolean().optional(),
    /** where its work stands; absent from hosts older than 0.18 */
    stage: exports.sessionStage.optional(),
    /** why, in a few words: "PR #12 open, approved"; absent from hosts older than 0.18 */
    stageWhy: zod_1.z.string().optional(),
});
/** An assistant app on the host's Mac (Claudia), and where phones reach it there. */
exports.assistantInfo = zod_1.z.object({
    /** which assistant: "claudia" */
    app: zod_1.z.string().min(1).max(32),
    /** its own port for phones, on the host's address */
    port: zod_1.z.number().int().min(1).max(65_535),
    version: zod_1.z.string().max(32),
    /** "dev" when it runs from source */
    channel: zod_1.z.enum(["prod", "dev"]),
});
// ---------------------------------------------------------------- keep awake
/**
 * One day's keep-awake time, in minutes after midnight. A window whose `to` is
 * not after its `from` runs past midnight into the next day (22:00–02:00).
 */
exports.awakeWindow = zod_1.z.object({
    from: zod_1.z.number().int().min(0).max(1439),
    to: zod_1.z.number().int().min(0).max(1440),
});
/** A window per weekday, Sunday first as `Date.getDay()` counts; null keeps no time that day. */
exports.awakeSchedule = zod_1.z.array(exports.awakeWindow.nullable()).length(7);
exports.NO_AWAKE_SCHEDULE = [null, null, null, null, null, null, null];
/** Day names by `Date.getDay()`. */
exports.AWAKE_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The order a week is shown in: Monday first. */
exports.AWAKE_WEEK = [1, 2, 3, 4, 5, 6, 0];
const at = (day, minutes) => {
    const d = new Date(day);
    d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return d.getTime();
};
/** When the scheduled window `now` falls in ends (epoch ms), or null outside every window. */
function awakeWindowEnd(schedule, now = new Date()) {
    const m = now.getHours() * 60 + now.getMinutes();
    const ends = [];
    const today = schedule[now.getDay()];
    if (today) {
        if (today.to > today.from) {
            if (m >= today.from && m < today.to)
                ends.push(at(now, today.to));
        }
        else if (m >= today.from) {
            const tomorrow = new Date(now);
            tomorrow.setDate(tomorrow.getDate() + 1);
            ends.push(at(tomorrow, today.to));
        }
    }
    // last night's window can still be running
    const yesterday = schedule[(now.getDay() + 6) % 7];
    if (yesterday && yesterday.to <= yesterday.from && m < yesterday.to)
        ends.push(at(now, yesterday.to));
    return ends.length ? Math.max(...ends) : null;
}
/** Minutes after midnight as "07:30"; 1440 is "24:00". */
function hm(minutes) {
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
/** "7", "7:30", "07.30", "0730" or "24:00" as minutes after midnight; null for anything else. */
function parseHm(text) {
    const s = text.trim();
    const match = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(s);
    if (!match)
        return null;
    const h = Number(match[1]);
    const m = Number(match[2] ?? 0);
    if (m > 59 || h > 24 || (h === 24 && m > 0))
        return null;
    return h * 60 + m;
}
/** An epoch ms as the clock shows it: "19:00", or "tomorrow 02:00" / "Fri 02:00" when not today. */
function awakeLabel(until, now = new Date()) {
    const d = new Date(until);
    const time = hm(d.getHours() * 60 + d.getMinutes());
    if (d.toDateString() === now.toDateString())
        return time;
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return d.toDateString() === tomorrow.toDateString() ? `tomorrow ${time}` : `${exports.AWAKE_DAYS[d.getDay()]} ${time}`;
}
/** One tap's worth of choices: an hour, two, four, and the next three even hours a little ahead. */
function awakeChoices(now = new Date()) {
    const t = now.getTime();
    const spans = [1, 2, 4].map((h) => ({ label: `${h}h`, until: t + h * 3_600_000 }));
    const first = new Date(t + 90 * 60_000);
    first.setMinutes(0, 0, 0);
    first.setHours(first.getHours() + (first.getHours() % 2));
    const clocks = [0, 2, 4].map((h) => {
        const until = first.getTime() + h * 3_600_000;
        return { label: awakeLabel(until, now), until };
    });
    return [...spans, ...clocks];
}
// ---------------------------------------------------------------- device → host
/** Pictures with one prompt. */
exports.MAX_PROMPT_IMAGES = 3;
/** One picture's base64, about 3 MB of image: a device scales down to fit. */
exports.MAX_IMAGE_CHARS = 4_000_000;
exports.promptImage = zod_1.z.object({
    type: zod_1.z.enum(["image/jpeg", "image/png"]),
    /** base64, without a data: prefix */
    data: zod_1.z
        .string()
        .min(1)
        .max(exports.MAX_IMAGE_CHARS)
        .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
exports.clientFrame = zod_1.z.discriminatedUnion("type", [
    /** Enrol using a code the host is showing right now. */
    zod_1.z.object({
        type: zod_1.z.literal("pair"),
        protocol: zod_1.z.number(),
        deviceId: zod_1.z.string().min(8).max(128),
        name: zod_1.z.string().min(1).max(64),
        /** Ed25519 public key, base64 SPKI */
        publicKey: zod_1.z.string().min(1).max(512),
        code: zod_1.z.string().min(1).max(32),
        /** proof the device holds the matching private key */
        signature: zod_1.z.string().min(1).max(512),
        pushToken: zod_1.z.string().max(256).optional(),
    }),
    /** Answer the host's challenge with a key it already trusts. */
    zod_1.z.object({
        type: zod_1.z.literal("auth"),
        protocol: zod_1.z.number(),
        deviceId: zod_1.z.string().min(8).max(128),
        signature: zod_1.z.string().min(1).max(512),
        pushToken: zod_1.z.string().max(256).optional(),
    }),
    zod_1.z.object({ type: zod_1.z.literal("sessions") }),
    /** Follow a session's conversation. One session at a time, per device. */
    zod_1.z.object({ type: zod_1.z.literal("subscribe"), tabId: zod_1.z.string() }),
    zod_1.z.object({ type: zod_1.z.literal("unsubscribe") }),
    /** What is on that tab's screen right now — a snapshot, not a stream. */
    zod_1.z.object({ type: zod_1.z.literal("screen"), tabId: zod_1.z.string() }),
    zod_1.z.object({
        type: zod_1.z.literal("decide"),
        promptId: zod_1.z.string(),
        decision: exports.promptDecision,
    }),
    /** Send a new prompt to a session's prompt box. */
    zod_1.z.object({
        type: zod_1.z.literal("submit"),
        tabId: zod_1.z.string(),
        text: zod_1.z.string().min(1).max(32_000),
        /** only to a host whose `ready` said `takesImages`: an older one drops them */
        images: zod_1.z.array(exports.promptImage).min(1).max(exports.MAX_PROMPT_IMAGES).optional(),
    }),
    /** Lets the host suppress a push for a session the device is already looking at. */
    zod_1.z.object({
        type: zod_1.z.literal("appState"),
        foreground: zod_1.z.boolean(),
        tabId: zod_1.z.string().nullable().optional(),
    }),
    /** Bring that tab to the front on the host, to answer it there. Hosts older
     *  than 0.9 refuse it as malformed. */
    zod_1.z.object({ type: zod_1.z.literal("focus"), tabId: zod_1.z.string() }),
    /** Close that tab, ending what runs in it (0.22); its worktree stays. Only to a
     *  host whose `ready` said `closesTabs`: an older one refuses it as malformed. */
    zod_1.z.object({ type: zod_1.z.literal("close"), tabId: zod_1.z.string() }),
    /** The whole Work board, every lane. Hosts older than 0.11 refuse it as malformed. */
    zod_1.z.object({ type: zod_1.z.literal("board") }),
    /** The local project folders a session can start in (0.11). */
    zod_1.z.object({ type: zod_1.z.literal("projects") }),
    /** Start a new session (0.11): in a project folder with a first prompt, or for a
     *  Work board item the way its ▶ session does, or (0.17) resume an ended session
     *  by id, or (0.18) start over in the tab of a `done` or `free` session, on its
     *  repo's main branch. Give exactly one of them. A folder or item whose clones
     *  are all in use gets a new worktree (0.18). `requestId` comes back on the reply. */
    zod_1.z.object({
        type: zod_1.z.literal("openSession"),
        requestId: zod_1.z.string().max(64).optional(),
        folder: zod_1.z.string().min(1).max(1024).optional(),
        itemId: zod_1.z.string().min(1).max(256).optional(),
        sessionId: zod_1.z.string().min(1).max(64).optional(),
        reuseTabId: zod_1.z.string().min(1).max(64).optional(),
        prompt: zod_1.z.string().min(1).max(32_000).optional(),
    }),
    /** Rename a session (0.17): every app shows the new name. Hosts older than
     *  0.17 refuse it as malformed. */
    zod_1.z.object({
        type: zod_1.z.literal("rename"),
        tabId: zod_1.z.string(),
        name: zod_1.z.string().trim().min(1).max(200),
    }),
    /** Sessions, open or ended, whose name, earlier names, ticket key or title, or
     *  folder match `query` (0.17); an empty query lists the most recent. */
    zod_1.z.object({
        type: zod_1.z.literal("findSessions"),
        requestId: zod_1.z.string().max(64).optional(),
        query: zod_1.z.string().max(200),
    }),
    /** Push a notification to this host's other paired phones (0.12). The host
     *  passes it on without reading it, under its own push rules; `topic` and `id`
     *  come back in the push's data, so the app can route a tap and fetch the
     *  rest from the sender. Keep `title` and `body` vague: a push travels
     *  through Expo and Apple. */
    zod_1.z.object({
        type: zod_1.z.literal("notify"),
        topic: zod_1.z.string().min(1).max(32),
        id: zod_1.z.string().min(1).max(64),
        title: zod_1.z.string().min(1).max(64),
        body: zod_1.z.string().min(1).max(160),
    }),
    /** An assistant device says where phones reach it (0.13); closing its socket
     *  withdraws it. Hosts older than 0.13 refuse it as malformed. */
    zod_1.z.object({ type: zod_1.z.literal("assistant"), assistant: exports.assistantInfo }),
    /** Keep the Mac awake until then (epoch ms), or let it sleep now with null
     *  (0.16). Hosts older than 0.16 refuse it as malformed: offer it only after
     *  an `awake` frame came. */
    zod_1.z.object({ type: zod_1.z.literal("setAwake"), until: zod_1.z.number().int().nullable() }),
    /** Replace the daily keep-awake times (0.16). */
    zod_1.z.object({ type: zod_1.z.literal("setAwakeSchedule"), schedule: exports.awakeSchedule }),
    zod_1.z.object({ type: zod_1.z.literal("ping") }),
]);
// ---------------------------------------------------------------- Claudia
/** Her app on the Mac, for the host to start and stop her. */
exports.CLAUDIA_APP_ID = "nl.mendrix.claudeterm.claudia";
/** Her phone link's port when the host doesn't say (hosts older than 0.13). */
exports.CLAUDIA_DEFAULT_PORT = 7437;
/** Her phone link's own protocol, checked when a phone signs in. */
exports.CLAUDIA_LINK_PROTOCOL = 1;
/** What a phone signs for her phone link; not AUTH_CONTEXT, so it can't be replayed there. */
exports.CLAUDIA_AUTH_CONTEXT = "claudia/phone/auth/v1";
/** The exact text a phone signs to sign in to her phone link. */
const claudiaAuthPayload = (nonce, deviceId) => `${exports.CLAUDIA_AUTH_CONTEXT}\n${nonce}\n${deviceId}`;
exports.claudiaAuthPayload = claudiaAuthPayload;
/**
 * The messages between the companion app and her page. Bumped when either could
 * not understand the other; her `page` call says which one the page speaks.
 */
exports.CLAUDIA_BRIDGE_VERSION = 1;
/** A binary frame: the call id, then the bytes. */
function packBytes(id, bytes) {
    const out = new Uint8Array(4 + bytes.byteLength);
    new DataView(out.buffer).setUint32(0, id);
    out.set(bytes, 4);
    return out;
}
function unpackBytes(frame) {
    if (frame.byteLength < 4)
        return null;
    const id = new DataView(frame.buffer, frame.byteOffset, 4).getUint32(0);
    return { id, bytes: frame.subarray(4) };
}
const MAX_FRAME_CHARS = 64_000;
/** The largest frame there is: a prompt with all its pictures. */
exports.MAX_IMAGE_FRAME_CHARS = MAX_FRAME_CHARS + exports.MAX_PROMPT_IMAGES * exports.MAX_IMAGE_CHARS;
/** Parse an untrusted frame. Returns null rather than throwing on anything odd. */
function parseClientFrame(raw) {
    if (raw.length > exports.MAX_IMAGE_FRAME_CHARS)
        return null;
    try {
        const result = exports.clientFrame.safeParse(JSON.parse(raw));
        if (!result.success)
            return null;
        const frame = result.data;
        const big = raw.length > MAX_FRAME_CHARS;
        return big && !(frame.type === "submit" && frame.images) ? null : frame;
    }
    catch {
        return null;
    }
}
