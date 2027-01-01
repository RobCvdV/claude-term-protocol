import { z } from "zod";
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
export declare const PROTOCOL_VERSION = 1;
/**
 * Prepended to the bytes a device signs, so a signature made for this protocol
 * cannot be replayed as anything else. Both ends must agree on it exactly, which
 * is why it lives here rather than in either of them.
 *
 * The signed message is `${AUTH_CONTEXT}\n${nonce}\n${deviceId}`.
 */
export declare const AUTH_CONTEXT = "claude-term/companion/auth/v1";
/** Which hook is holding a prompt open. The two settings hooks differ in what
 *  they can answer: only PreToolUse's reason reaches the model
 *  (docs/companion-hook-protocol.md). `mod` is claude-term's own Claude Code mod,
 *  which can answer anything and has no time limit. */
export declare const decidingHook: z.ZodEnum<{
    PermissionRequest: "PermissionRequest";
    PreToolUse: "PreToolUse";
    mod: "mod";
}>;
export type DecidingHook = z.infer<typeof decidingHook>;
export declare const promptKind: z.ZodEnum<{
    permission: "permission";
    question: "question";
    plan: "plan";
}>;
export type PromptKind = z.infer<typeof promptKind>;
export declare const questionOption: z.ZodObject<{
    label: z.ZodString;
    description: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type QuestionOption = z.infer<typeof questionOption>;
export declare const questionSpec: z.ZodObject<{
    question: z.ZodString;
    header: z.ZodOptional<z.ZodString>;
    options: z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        description: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    multiSelect: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type QuestionSpec = z.infer<typeof questionSpec>;
/** A prompt the session is blocked on, held open while a device decides. */
export declare const pendingPrompt: z.ZodObject<{
    id: z.ZodString;
    tabId: z.ZodString;
    sessionId: z.ZodNullable<z.ZodString>;
    hook: z.ZodEnum<{
        PermissionRequest: "PermissionRequest";
        PreToolUse: "PreToolUse";
        mod: "mod";
    }>;
    kind: z.ZodEnum<{
        permission: "permission";
        question: "question";
        plan: "plan";
    }>;
    toolName: z.ZodString;
    summary: z.ZodString;
    questions: z.ZodNullable<z.ZodArray<z.ZodObject<{
        question: z.ZodString;
        header: z.ZodOptional<z.ZodString>;
        options: z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            description: z.ZodOptional<z.ZodString>;
        }, z.core.$strip>>;
        multiSelect: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>>>;
    plan: z.ZodNullable<z.ZodString>;
    planFilePath: z.ZodNullable<z.ZodString>;
    toolInput: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    suggestedRule: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodNumber;
    reasked: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type PendingPrompt = z.infer<typeof pendingPrompt>;
export declare const promptDecision: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"allow">;
    remember: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"deny">;
    reason: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"respond">;
    text: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"release">;
}, z.core.$strip>], "kind">;
export type PromptDecision = z.infer<typeof promptDecision>;
/** Why a prompt stopped being pending — devices use this to retract their card. */
export declare const promptOutcome: z.ZodEnum<{
    answered: "answered";
    released: "released";
    terminal: "terminal";
    shutdown: "shutdown";
    expired: "expired";
}>;
export type PromptOutcome = z.infer<typeof promptOutcome>;
/** One content block of one transcript record — see transcript-search.ts. */
export declare const conversationTurn: z.ZodObject<{
    role: z.ZodEnum<{
        user: "user";
        claude: "claude";
        tool: "tool";
        thinking: "thinking";
    }>;
    tool: z.ZodOptional<z.ZodString>;
    arg: z.ZodOptional<z.ZodString>;
    result: z.ZodOptional<z.ZodBoolean>;
    error: z.ZodOptional<z.ZodBoolean>;
    time: z.ZodNullable<z.ZodString>;
    text: z.ZodString;
}, z.core.$strip>;
export type ConversationTurn = z.infer<typeof conversationTurn>;
/** A turn longer than this is cut — a phone is not the place to read 200KB. */
export declare const MAX_TURN_CHARS = 4000;
/** How much history a fresh subscription is handed. */
export declare const CONVERSATION_WINDOW = 40;
export declare const activityState: z.ZodEnum<{
    starting: "starting";
    busy: "busy";
    idle: "idle";
    "needs-attention": "needs-attention";
    ended: "ended";
    exited: "exited";
}>;
/** What a busy session is doing right now, as its terminal shows it. */
export declare const sessionDoing: z.ZodObject<{
    word: z.ZodString;
    mode: z.ZodString;
    tool: z.ZodNullable<z.ZodString>;
    detail: z.ZodNullable<z.ZodString>;
    steps: z.ZodNumber;
}, z.core.$strip>;
export type SessionDoing = z.infer<typeof sessionDoing>;
/** Work that keeps a tab busy outside a turn. */
export declare const runningWork: z.ZodObject<{
    kind: z.ZodString;
    label: z.ZodString;
    since: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
export type RunningWork = z.infer<typeof runningWork>;
/** A ticket a session works on: its key and the tracker's title for it. */
export declare const sessionTicket: z.ZodObject<{
    key: z.ZodString;
    title: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type SessionTicket = z.infer<typeof sessionTicket>;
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
export declare const sessionStage: z.ZodEnum<{
    unknown: "unknown";
    free: "free";
    working: "working";
    unfinished: "unfinished";
    "in-review": "in-review";
    done: "done";
}>;
export type SessionStage = z.infer<typeof sessionStage>;
/** One of the host's tabs, as a phone needs to see it. */
export declare const companionSession: z.ZodObject<{
    tabId: z.ZodString;
    sessionId: z.ZodNullable<z.ZodString>;
    folder: z.ZodString;
    cwd: z.ZodString;
    activity: z.ZodEnum<{
        starting: "starting";
        busy: "busy";
        idle: "idle";
        "needs-attention": "needs-attention";
        ended: "ended";
        exited: "exited";
    }>;
    busySince: z.ZodNullable<z.ZodNumber>;
    claudeActive: z.ZodBoolean;
    branch: z.ZodNullable<z.ZodString>;
    model: z.ZodNullable<z.ZodString>;
    pendingPromptIds: z.ZodArray<z.ZodString>;
    doing: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        word: z.ZodString;
        mode: z.ZodString;
        tool: z.ZodNullable<z.ZodString>;
        detail: z.ZodNullable<z.ZodString>;
        steps: z.ZodNumber;
    }, z.core.$strip>>>;
    running: z.ZodOptional<z.ZodArray<z.ZodObject<{
        kind: z.ZodString;
        label: z.ZodString;
        since: z.ZodNullable<z.ZodNumber>;
    }, z.core.$strip>>>;
    title: z.ZodOptional<z.ZodString>;
    ticket: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        key: z.ZodString;
        title: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>>;
    folders: z.ZodOptional<z.ZodArray<z.ZodString>>;
    aliases: z.ZodOptional<z.ZodArray<z.ZodString>>;
    readOnly: z.ZodOptional<z.ZodBoolean>;
    stage: z.ZodOptional<z.ZodEnum<{
        unknown: "unknown";
        free: "free";
        working: "working";
        unfinished: "unfinished";
        "in-review": "in-review";
        done: "done";
    }>>;
    stageWhy: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type CompanionSession = z.infer<typeof companionSession>;
/** An assistant app on the host's Mac (Claudia), and where phones reach it there. */
export declare const assistantInfo: z.ZodObject<{
    app: z.ZodString;
    port: z.ZodNumber;
    version: z.ZodString;
    channel: z.ZodEnum<{
        prod: "prod";
        dev: "dev";
    }>;
}, z.core.$strip>;
export type AssistantInfo = z.infer<typeof assistantInfo>;
/**
 * One day's keep-awake time, in minutes after midnight. A window whose `to` is
 * not after its `from` runs past midnight into the next day (22:00–02:00).
 */
export declare const awakeWindow: z.ZodObject<{
    from: z.ZodNumber;
    to: z.ZodNumber;
}, z.core.$strip>;
export type AwakeWindow = z.infer<typeof awakeWindow>;
/** A window per weekday, Sunday first as `Date.getDay()` counts; null keeps no time that day. */
export declare const awakeSchedule: z.ZodArray<z.ZodNullable<z.ZodObject<{
    from: z.ZodNumber;
    to: z.ZodNumber;
}, z.core.$strip>>>;
export type AwakeSchedule = z.infer<typeof awakeSchedule>;
export declare const NO_AWAKE_SCHEDULE: AwakeSchedule;
/** Day names by `Date.getDay()`. */
export declare const AWAKE_DAYS: readonly ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The order a week is shown in: Monday first. */
export declare const AWAKE_WEEK: readonly [1, 2, 3, 4, 5, 6, 0];
export interface AwakeState {
    /** epoch ms the Mac is kept awake until; null when it may sleep */
    until: number | null;
    /** `until` is the end of today's scheduled time, not one set by hand */
    scheduled: boolean;
    schedule: AwakeSchedule;
}
/** When the scheduled window `now` falls in ends (epoch ms), or null outside every window. */
export declare function awakeWindowEnd(schedule: AwakeSchedule, now?: Date): number | null;
/** Minutes after midnight as "07:30"; 1440 is "24:00". */
export declare function hm(minutes: number): string;
/** "7", "7:30", "07.30", "0730" or "24:00" as minutes after midnight; null for anything else. */
export declare function parseHm(text: string): number | null;
/** An epoch ms as the clock shows it: "19:00", or "tomorrow 02:00" / "Fri 02:00" when not today. */
export declare function awakeLabel(until: number, now?: Date): string;
/** One tap's worth of choices: an hour, two, four, and the next three even hours a little ahead. */
export declare function awakeChoices(now?: Date): {
    label: string;
    until: number;
}[];
/** Pictures with one prompt. */
export declare const MAX_PROMPT_IMAGES = 3;
/** One picture's base64, about 3 MB of image: a device scales down to fit. */
export declare const MAX_IMAGE_CHARS = 4000000;
export declare const promptImage: z.ZodObject<{
    type: z.ZodEnum<{
        "image/jpeg": "image/jpeg";
        "image/png": "image/png";
    }>;
    data: z.ZodString;
}, z.core.$strip>;
export type PromptImage = z.infer<typeof promptImage>;
export declare const clientFrame: z.ZodDiscriminatedUnion<[z.ZodObject<{
    type: z.ZodLiteral<"pair">;
    protocol: z.ZodNumber;
    deviceId: z.ZodString;
    name: z.ZodString;
    publicKey: z.ZodString;
    code: z.ZodString;
    signature: z.ZodString;
    pushToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"auth">;
    protocol: z.ZodNumber;
    deviceId: z.ZodString;
    signature: z.ZodString;
    pushToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"sessions">;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"subscribe">;
    tabId: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"unsubscribe">;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"screen">;
    tabId: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"decide">;
    promptId: z.ZodString;
    decision: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"allow">;
        remember: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"deny">;
        reason: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"respond">;
        text: z.ZodString;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"release">;
    }, z.core.$strip>], "kind">;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"submit">;
    tabId: z.ZodString;
    text: z.ZodString;
    images: z.ZodOptional<z.ZodArray<z.ZodObject<{
        type: z.ZodEnum<{
            "image/jpeg": "image/jpeg";
            "image/png": "image/png";
        }>;
        data: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"appState">;
    foreground: z.ZodBoolean;
    tabId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"focus">;
    tabId: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"close">;
    tabId: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"board">;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"projects">;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"openSession">;
    requestId: z.ZodOptional<z.ZodString>;
    folder: z.ZodOptional<z.ZodString>;
    itemId: z.ZodOptional<z.ZodString>;
    sessionId: z.ZodOptional<z.ZodString>;
    reuseTabId: z.ZodOptional<z.ZodString>;
    prompt: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"rename">;
    tabId: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"findSessions">;
    requestId: z.ZodOptional<z.ZodString>;
    query: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"notify">;
    topic: z.ZodString;
    id: z.ZodString;
    title: z.ZodString;
    body: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"assistant">;
    assistant: z.ZodObject<{
        app: z.ZodString;
        port: z.ZodNumber;
        version: z.ZodString;
        channel: z.ZodEnum<{
            prod: "prod";
            dev: "dev";
        }>;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"setAwake">;
    until: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"setAwakeSchedule">;
    schedule: z.ZodArray<z.ZodNullable<z.ZodObject<{
        from: z.ZodNumber;
        to: z.ZodNumber;
    }, z.core.$strip>>>;
}, z.core.$strip>, z.ZodObject<{
    type: z.ZodLiteral<"ping">;
}, z.core.$strip>], "type">;
export type ClientFrame = z.infer<typeof clientFrame>;
export type ServerFrame = 
/** Sent the moment a socket opens; nothing else is accepted until it is answered. */
{
    type: "challenge";
    protocol: number;
    nonce: string;
    hostName: string;
    paired: boolean;
} | {
    type: "ready";
    deviceId: string;
    name: string;
    sessions: CompanionSession[];
    /** a `submit` may carry pictures; unset on an older host */
    takesImages?: boolean;
    /** knows `close`; unset on an older host (0.22) */
    closesTabs?: boolean;
} | {
    type: "error";
    code: CompanionErrorCode;
    message: string;
} | {
    type: "sessions";
    sessions: CompanionSession[];
}
/** One session changed — sent instead of the whole list. */
 | {
    type: "session";
    session: CompanionSession;
}
/** The window a fresh subscription starts from, oldest turn first. */
 | {
    type: "conversation";
    tabId: string;
    turns: ConversationTurn[];
    cursor: number;
    /** turns that exist before this window */
    before: number;
}
/** Turns appended since `cursor` was issued. */
 | {
    type: "conversationDelta";
    tabId: string;
    turns: ConversationTurn[];
    cursor: number;
}
/** The tab's visible terminal rows, top first. */
 | {
    type: "screen";
    tabId: string;
    rows: string[];
    at: number;
} | {
    type: "prompt";
    prompt: PendingPrompt;
} | {
    type: "promptResolved";
    promptId: string;
    tabId: string;
    outcome: PromptOutcome;
}
/** A submitted prompt is waiting for the session to stop holding a dialog. */
 | {
    type: "submitQueued";
    tabId: string;
    position: number;
}
/** A queued prompt has now gone through. */
 | {
    type: "submitDelivered";
    tabId: string;
}
/** `remember` wrote a rule (or could not). */
 | {
    type: "ruleAdded";
    tabId: string;
    rule: string;
    added: boolean;
}
/** The user asked, from a session, for an assistant device (Claudia) to look
 *  into something: `status` is that session's state, `waiting` every session
 *  waiting on the user, `board` the Work board items that need them (in
 *  `board`). Devices that don't know it ignore it. */
 | {
    type: "ask";
    ask: AskKind;
    tabId: string;
    board?: BoardDigestItem[];
}
/** Answers `board`. */
 | {
    type: "board";
    items: BoardItem[];
}
/** Answers `projects`. */
 | {
    type: "projects";
    projects: ProjectInfo[];
}
/** Answers `openSession`: the tab is on its way (or `error` says why not); it
 *  shows up in `sessions` once it runs. */
 | {
    type: "sessionOpened";
    requestId?: string;
    folder: string | null;
    /** a new worktree was made for it, as every clone was in use (0.18) */
    worktree?: boolean;
}
/** Answers `findSessions`, best match first (0.17). */
 | {
    type: "foundSessions";
    requestId?: string;
    sessions: SessionMatch[];
}
/** The assistants on the host now: on sign-in and whenever that changes (0.13). */
 | {
    type: "assistants";
    assistants: AssistantInfo[];
}
/** Where the user is on the host (0.14), sent to assistant devices on change:
 *  the tab in front of the focused claude-term window (null when none has focus),
 *  and whether they are typing in it. Never what they type. */
 | {
    type: "presence";
    tabId: string | null;
    typing: boolean;
}
/** Until when the Mac is kept awake, and the daily times that set it (0.16):
 *  on sign-in and whenever either changes. */
 | {
    type: "awake";
    awake: AwakeState;
}
/** The user wants assistants silent until they say otherwise (0.19). */
 | {
    type: "quiet";
    quiet: boolean;
} | {
    type: "pong";
};
export type AskKind = "status" | "waiting" | "board";
/** One Work board item that needs the user, as an assistant should hear about it. */
export interface BoardDigestItem {
    id: string;
    /** e.g. "MTX-11635 RoadLink: concurrent GET /planning requests…" */
    title: string;
    /** why it needs the user, most pressing first: "build failed", "ready to merge", … */
    reasons: string[];
    url: string;
    /** the tab working on it, when one is open */
    tabId: string | null;
}
export type BoardLane = "needs-you" | "in-progress" | "waiting" | "todo";
/** One Work board item: a ticket with its PRs, or a PR, issue or review on its own. */
export interface BoardItem {
    id: string;
    kind: "ticket" | "pr" | "issue" | "review";
    title: string;
    url: string;
    lane: BoardLane;
    ticket: {
        key: string;
        /** the board's status name, e.g. "Peer review" */
        status: string;
        summary: string;
        assignee: string | null;
        /** epoch ms it entered its current status; null when unknown (0.15) */
        statusSince?: number | null;
    } | null;
    prs: {
        number: number;
        title: string;
        /** owner/repo */
        repo: string;
        branch: string;
        review: string;
        approvals: number;
        draft: boolean;
        /** e.g. { state: "failed", name: "BugfixBuild #9" } */
        ci: {
            state: string;
            name: string;
        } | null;
        /** epoch ms of its last change (push, review, comment); null when unknown (0.15) */
        updated?: number | null;
    }[];
    /** why it needs the user, most pressing first; empty when it doesn't */
    reasons: string[];
    /** the tab working on it, when one is open */
    tabId: string | null;
    /** epoch ms that tab's session last stopped working; null while it works or when unknown (0.15) */
    idleSince?: number | null;
    /** epoch ms of the newest change */
    updated: number;
    /** `openSession` with this item's id can start it */
    startable: boolean;
}
/** A session `findSessions` found, open or ended. */
export interface SessionMatch {
    sessionId: string;
    name: string;
    /** names it had before, newest first */
    aliases: string[];
    ticket: SessionTicket | null;
    branch: string | null;
    /** every folder it worked in, its own first */
    folders: string[];
    /** epoch ms of its last activity */
    lastActive: number;
    /** the tab it is open in; null when it has ended (`openSession` with its
     *  `sessionId` resumes it) */
    tabId: string | null;
}
/** A local project folder sessions can start in. */
export interface ProjectInfo {
    folder: string;
    /** owner/repo of its remote */
    repo: string;
    /** a git worktree of another folder here */
    worktree: boolean;
    /** new work can start in it now: nobody uses it and nothing in it is unmerged (0.20) */
    idle?: boolean;
}
/** Her app on the Mac, for the host to start and stop her. */
export declare const CLAUDIA_APP_ID = "nl.mendrix.claudeterm.claudia";
/** Her phone link's port when the host doesn't say (hosts older than 0.13). */
export declare const CLAUDIA_DEFAULT_PORT = 7437;
/** Her phone link's own protocol, checked when a phone signs in. */
export declare const CLAUDIA_LINK_PROTOCOL = 1;
/** What a phone signs for her phone link; not AUTH_CONTEXT, so it can't be replayed there. */
export declare const CLAUDIA_AUTH_CONTEXT = "claudia/phone/auth/v1";
/** The exact text a phone signs to sign in to her phone link. */
export declare const claudiaAuthPayload: (nonce: string, deviceId: string) => string;
/**
 * The messages between the companion app and her page. Bumped when either could
 * not understand the other; her `page` call says which one the page speaks.
 */
export declare const CLAUDIA_BRIDGE_VERSION = 1;
/** What the `page` call answers: her page for the companion's WebView. */
export interface ClaudiaPage {
    /** the CLAUDIA_BRIDGE_VERSION the page speaks */
    bridge: number;
    /** her app's version */
    version: string;
    html: string;
}
/**
 * Her phone link: one WebSocket, signed in with a key the host paired. Bytes go
 * as a binary frame (a 4-byte call id, then the payload) just before the JSON
 * frame that names that id; `bytes` on that frame says so.
 */
export type ClaudiaLinkServerFrame = {
    type: "challenge";
    nonce: string;
    protocol: number;
} | {
    type: "ready";
    name: string;
} | {
    type: "refused";
    code: string;
} | {
    type: "result";
    id: number;
    result?: unknown;
    error?: string;
    bytes?: boolean;
} | {
    type: "event";
    name: string;
    [key: string]: unknown;
};
export type ClaudiaLinkClientFrame = {
    type: "auth";
    deviceId: string;
    signature: string;
    protocol: number;
} | {
    type: "call";
    id: number;
    method: string;
    params?: unknown;
    bytes?: boolean;
};
/** A binary frame: the call id, then the bytes. */
export declare function packBytes(id: number, bytes: Uint8Array): Uint8Array;
export declare function unpackBytes(frame: Uint8Array): {
    id: number;
    bytes: Uint8Array;
} | null;
export type CompanionErrorCode = "protocol" | "unauthenticated" | "bad-pairing-code" | "bad-signature" | "unknown-device" | "no-such-session" | "no-transcript" | "no-screen" | "no-such-prompt" | "undeliverable" | "malformed"
/** `openSession` could not start one; `message` says why */
 | "not-started";
/** The largest frame there is: a prompt with all its pictures. */
export declare const MAX_IMAGE_FRAME_CHARS: number;
/** Parse an untrusted frame. Returns null rather than throwing on anything odd. */
export declare function parseClientFrame(raw: string): ClientFrame | null;
