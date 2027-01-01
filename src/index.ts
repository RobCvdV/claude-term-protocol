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
export const PROTOCOL_VERSION = 1;

/**
 * Prepended to the bytes a device signs, so a signature made for this protocol
 * cannot be replayed as anything else. Both ends must agree on it exactly, which
 * is why it lives here rather than in either of them.
 *
 * The signed message is `${AUTH_CONTEXT}\n${nonce}\n${deviceId}`.
 */
export const AUTH_CONTEXT = "claude-term/companion/auth/v1";

/** Which hook is holding a prompt open. The two settings hooks differ in what
 *  they can answer: only PreToolUse's reason reaches the model
 *  (docs/companion-hook-protocol.md). `mod` is claude-term's own Claude Code mod,
 *  which can answer anything and has no time limit. */
export const decidingHook = z.enum(["PermissionRequest", "PreToolUse", "mod"]);
export type DecidingHook = z.infer<typeof decidingHook>;

export const promptKind = z.enum(["permission", "question", "plan"]);
export type PromptKind = z.infer<typeof promptKind>;

export const questionOption = z.object({
  label: z.string(),
  description: z.string().optional(),
});
export type QuestionOption = z.infer<typeof questionOption>;

export const questionSpec = z.object({
  question: z.string(),
  header: z.string().optional(),
  options: z.array(questionOption),
  multiSelect: z.boolean().optional(),
});
export type QuestionSpec = z.infer<typeof questionSpec>;

/** A prompt the session is blocked on, held open while a device decides. */
export const pendingPrompt = z.object({
  id: z.string(),
  tabId: z.string(),
  sessionId: z.string().nullable(),
  hook: decidingHook,
  kind: promptKind,
  toolName: z.string(),
  /** one line naming what is being asked about (the command, the file, …) */
  summary: z.string(),
  questions: z.array(questionSpec).nullable(),
  plan: z.string().nullable(),
  planFilePath: z.string().nullable(),
  /** the untouched `tool_input`, for anything the fields above don't cover */
  toolInput: z.record(z.string(), z.unknown()),
  /** a rule that would stop this being asked again, when one is safe to offer */
  suggestedRule: z.string().nullable(),
  createdAt: z.number(),
  /** a permission asked again after its first ask went unanswered for too long;
   *  allow runs the call once, nothing is remembered */
  reasked: z.boolean().optional(),
});
export type PendingPrompt = z.infer<typeof pendingPrompt>;

export const promptDecision = z.discriminatedUnion("kind", [
  /** approve — the tool runs. `remember` also writes the suggested rule, so
   *  Claude Code stops asking; ignored when the prompt offered none. */
  z.object({ kind: z.literal("allow"), remember: z.boolean().optional() }),
  /** reject. `reason` only reaches the model on a PreToolUse-parked prompt. */
  z.object({ kind: z.literal("deny"), reason: z.string().optional() }),
  /** answer a question, or send plan feedback — `text` reaches the model */
  z.object({ kind: z.literal("respond"), text: z.string() }),
  /** stop holding it; the terminal's own dialog is already on screen */
  z.object({ kind: z.literal("release") }),
]);
export type PromptDecision = z.infer<typeof promptDecision>;

/** Why a prompt stopped being pending — devices use this to retract their card. */
export const promptOutcome = z.enum([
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
export type PromptOutcome = z.infer<typeof promptOutcome>;

/** One content block of one transcript record — see transcript-search.ts. */
export const conversationTurn = z.object({
  role: z.enum(["user", "claude", "tool", "thinking"]),
  /** set when the turn is a tool call */
  tool: z.string().optional(),
  /** a tool call's main argument, as the terminal shows it: Bash(arg) */
  arg: z.string().optional(),
  /** the turn is a tool's output */
  result: z.boolean().optional(),
  /** the output of a call that failed */
  error: z.boolean().optional(),
  time: z.string().nullable(),
  text: z.string(),
});
export type ConversationTurn = z.infer<typeof conversationTurn>;

/** A turn longer than this is cut — a phone is not the place to read 200KB. */
export const MAX_TURN_CHARS = 4_000;
/** How much history a fresh subscription is handed. */
export const CONVERSATION_WINDOW = 40;

export const activityState = z.enum([
  "starting",
  "busy",
  "idle",
  "needs-attention",
  "ended",
  "exited",
]);

/** What a busy session is doing right now, as its terminal shows it. */
export const sessionDoing = z.object({
  /** the spinner's word ("Tinkering"), or the text drawn in its place */
  word: z.string(),
  /** requesting, thinking, responding, tool-input, tool-use — kept open for new ones */
  mode: z.string(),
  /** the tool running now, and what it runs on (the command, the file, …) */
  tool: z.string().nullable(),
  detail: z.string().nullable(),
  /** tool calls finished so far this turn */
  steps: z.number(),
});
export type SessionDoing = z.infer<typeof sessionDoing>;

/** Work that keeps a tab busy outside a turn. */
export const runningWork = z.object({
  /** `shell` is a command running in the tab's own shell; anything else is a
   *  background task a Claude session left running (`shell`, `monitor`,
   *  `subagent`, `workflow`, … as Claude Code names them) — kept open */
  kind: z.string(),
  /** the command line, or the task's description */
  label: z.string(),
  /** epoch ms it started, when known */
  since: z.number().nullable(),
});
export type RunningWork = z.infer<typeof runningWork>;

/** A ticket a session works on: its key and the tracker's title for it. */
export const sessionTicket = z.object({
  key: z.string(),
  title: z.string().nullable(),
});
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
export const sessionStage = z.enum(["free", "working", "unfinished", "in-review", "done", "unknown"]);
export type SessionStage = z.infer<typeof sessionStage>;

/** One of the host's tabs, as a phone needs to see it. */
export const companionSession = z.object({
  tabId: z.string(),
  sessionId: z.string().nullable(),
  /** the folder the tab lives in, for a list row */
  folder: z.string(),
  cwd: z.string(),
  activity: activityState,
  busySince: z.number().nullable(),
  claudeActive: z.boolean(),
  branch: z.string().nullable(),
  model: z.string().nullable(),
  /** ids of prompts this session is currently blocked on */
  pendingPromptIds: z.array(z.string()),
  /** while a turn runs; absent otherwise, and from hosts older than 0.6 */
  doing: sessionDoing.nullable().optional(),
  /** a shell command or background tasks still running; absent from hosts older than 0.8 */
  running: z.array(runningWork).optional(),
  /** the session's name, as every app shows it (0.17; before that the tab's
   *  title); absent from hosts older than 0.9 */
  title: z.string().optional(),
  /** the ticket it works on; absent from hosts older than 0.17 */
  ticket: sessionTicket.nullable().optional(),
  /** every folder it works in, its own first; absent from hosts older than 0.17 */
  folders: z.array(z.string()).optional(),
  /** names it had before, newest first; absent from hosts older than 0.17 */
  aliases: z.array(z.string()).optional(),
  /** started read-only, so it may share a folder with a writing session (0.17) */
  readOnly: z.boolean().optional(),
  /** where its work stands; absent from hosts older than 0.18 */
  stage: sessionStage.optional(),
  /** why, in a few words: "PR #12 open, approved"; absent from hosts older than 0.18 */
  stageWhy: z.string().optional(),
});
export type CompanionSession = z.infer<typeof companionSession>;

/** An assistant app on the host's Mac (Claudia), and where phones reach it there. */
export const assistantInfo = z.object({
  /** which assistant: "claudia" */
  app: z.string().min(1).max(32),
  /** its own port for phones, on the host's address */
  port: z.number().int().min(1).max(65_535),
  version: z.string().max(32),
  /** "dev" when it runs from source */
  channel: z.enum(["prod", "dev"]),
});
export type AssistantInfo = z.infer<typeof assistantInfo>;

// ---------------------------------------------------------------- keep awake

/**
 * One day's keep-awake time, in minutes after midnight. A window whose `to` is
 * not after its `from` runs past midnight into the next day (22:00–02:00).
 */
export const awakeWindow = z.object({
  from: z.number().int().min(0).max(1439),
  to: z.number().int().min(0).max(1440),
});
export type AwakeWindow = z.infer<typeof awakeWindow>;

/** A window per weekday, Sunday first as `Date.getDay()` counts; null keeps no time that day. */
export const awakeSchedule = z.array(awakeWindow.nullable()).length(7);
export type AwakeSchedule = z.infer<typeof awakeSchedule>;

export const NO_AWAKE_SCHEDULE: AwakeSchedule = [null, null, null, null, null, null, null];

/** Day names by `Date.getDay()`. */
export const AWAKE_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** The order a week is shown in: Monday first. */
export const AWAKE_WEEK = [1, 2, 3, 4, 5, 6, 0] as const;

export interface AwakeState {
  /** epoch ms the Mac is kept awake until; null when it may sleep */
  until: number | null;
  /** `until` is the end of today's scheduled time, not one set by hand */
  scheduled: boolean;
  schedule: AwakeSchedule;
}

const at = (day: Date, minutes: number): number => {
  const d = new Date(day);
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.getTime();
};

/** When the scheduled window `now` falls in ends (epoch ms), or null outside every window. */
export function awakeWindowEnd(schedule: AwakeSchedule, now: Date = new Date()): number | null {
  const m = now.getHours() * 60 + now.getMinutes();
  const ends: number[] = [];
  const today = schedule[now.getDay()];
  if (today) {
    if (today.to > today.from) {
      if (m >= today.from && m < today.to) ends.push(at(now, today.to));
    } else if (m >= today.from) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      ends.push(at(tomorrow, today.to));
    }
  }
  // last night's window can still be running
  const yesterday = schedule[(now.getDay() + 6) % 7];
  if (yesterday && yesterday.to <= yesterday.from && m < yesterday.to) ends.push(at(now, yesterday.to));
  return ends.length ? Math.max(...ends) : null;
}

/** Minutes after midnight as "07:30"; 1440 is "24:00". */
export function hm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** "7", "7:30", "07.30", "0730" or "24:00" as minutes after midnight; null for anything else. */
export function parseHm(text: string): number | null {
  const s = text.trim();
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(s);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2] ?? 0);
  if (m > 59 || h > 24 || (h === 24 && m > 0)) return null;
  return h * 60 + m;
}

/** An epoch ms as the clock shows it: "19:00", or "tomorrow 02:00" / "Fri 02:00" when not today. */
export function awakeLabel(until: number, now: Date = new Date()): string {
  const d = new Date(until);
  const time = hm(d.getHours() * 60 + d.getMinutes());
  if (d.toDateString() === now.toDateString()) return time;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return d.toDateString() === tomorrow.toDateString() ? `tomorrow ${time}` : `${AWAKE_DAYS[d.getDay()]} ${time}`;
}

/** One tap's worth of choices: an hour, two, four, and the next three even hours a little ahead. */
export function awakeChoices(now: Date = new Date()): { label: string; until: number }[] {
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
export const MAX_PROMPT_IMAGES = 3;
/** One picture's base64, about 3 MB of image: a device scales down to fit. */
export const MAX_IMAGE_CHARS = 4_000_000;

export const promptImage = z.object({
  type: z.enum(["image/jpeg", "image/png"]),
  /** base64, without a data: prefix */
  data: z
    .string()
    .min(1)
    .max(MAX_IMAGE_CHARS)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
export type PromptImage = z.infer<typeof promptImage>;

export const clientFrame = z.discriminatedUnion("type", [
  /** Enrol using a code the host is showing right now. */
  z.object({
    type: z.literal("pair"),
    protocol: z.number(),
    deviceId: z.string().min(8).max(128),
    name: z.string().min(1).max(64),
    /** Ed25519 public key, base64 SPKI */
    publicKey: z.string().min(1).max(512),
    code: z.string().min(1).max(32),
    /** proof the device holds the matching private key */
    signature: z.string().min(1).max(512),
    pushToken: z.string().max(256).optional(),
  }),
  /** Answer the host's challenge with a key it already trusts. */
  z.object({
    type: z.literal("auth"),
    protocol: z.number(),
    deviceId: z.string().min(8).max(128),
    signature: z.string().min(1).max(512),
    pushToken: z.string().max(256).optional(),
  }),
  z.object({ type: z.literal("sessions") }),
  /** Follow a session's conversation. One session at a time, per device. */
  z.object({ type: z.literal("subscribe"), tabId: z.string() }),
  z.object({ type: z.literal("unsubscribe") }),
  /** What is on that tab's screen right now — a snapshot, not a stream. */
  z.object({ type: z.literal("screen"), tabId: z.string() }),
  z.object({
    type: z.literal("decide"),
    promptId: z.string(),
    decision: promptDecision,
  }),
  /** Send a new prompt to a session's prompt box. */
  z.object({
    type: z.literal("submit"),
    tabId: z.string(),
    text: z.string().min(1).max(32_000),
    /** only to a host whose `ready` said `takesImages`: an older one drops them */
    images: z.array(promptImage).min(1).max(MAX_PROMPT_IMAGES).optional(),
  }),
  /** Lets the host suppress a push for a session the device is already looking at. */
  z.object({
    type: z.literal("appState"),
    foreground: z.boolean(),
    tabId: z.string().nullable().optional(),
  }),
  /** Bring that tab to the front on the host, to answer it there. Hosts older
   *  than 0.9 refuse it as malformed. */
  z.object({ type: z.literal("focus"), tabId: z.string() }),
  /** Close that tab, ending what runs in it (0.22); its worktree stays. Only to a
   *  host whose `ready` said `closesTabs`: an older one refuses it as malformed. */
  z.object({ type: z.literal("close"), tabId: z.string() }),
  /** The whole Work board, every lane. Hosts older than 0.11 refuse it as malformed. */
  z.object({ type: z.literal("board") }),
  /** The local project folders a session can start in (0.11). */
  z.object({ type: z.literal("projects") }),
  /** Start a new session (0.11): in a project folder with a first prompt, or for a
   *  Work board item the way its ▶ session does, or (0.17) resume an ended session
   *  by id, or (0.18) start over in the tab of a `done` or `free` session, on its
   *  repo's main branch. Give exactly one of them. A folder or item whose clones
   *  are all in use gets a new worktree (0.18). `requestId` comes back on the reply. */
  z.object({
    type: z.literal("openSession"),
    requestId: z.string().max(64).optional(),
    folder: z.string().min(1).max(1024).optional(),
    itemId: z.string().min(1).max(256).optional(),
    sessionId: z.string().min(1).max(64).optional(),
    reuseTabId: z.string().min(1).max(64).optional(),
    prompt: z.string().min(1).max(32_000).optional(),
  }),
  /** Rename a session (0.17): every app shows the new name. Hosts older than
   *  0.17 refuse it as malformed. */
  z.object({
    type: z.literal("rename"),
    tabId: z.string(),
    name: z.string().trim().min(1).max(200),
  }),
  /** Sessions, open or ended, whose name, earlier names, ticket key or title, or
   *  folder match `query` (0.17); an empty query lists the most recent. */
  z.object({
    type: z.literal("findSessions"),
    requestId: z.string().max(64).optional(),
    query: z.string().max(200),
  }),
  /** Push a notification to this host's other paired phones (0.12). The host
   *  passes it on without reading it, under its own push rules; `topic` and `id`
   *  come back in the push's data, so the app can route a tap and fetch the
   *  rest from the sender. Keep `title` and `body` vague: a push travels
   *  through Expo and Apple. */
  z.object({
    type: z.literal("notify"),
    topic: z.string().min(1).max(32),
    id: z.string().min(1).max(64),
    title: z.string().min(1).max(64),
    body: z.string().min(1).max(160),
  }),
  /** An assistant device says where phones reach it (0.13); closing its socket
   *  withdraws it. Hosts older than 0.13 refuse it as malformed. */
  z.object({ type: z.literal("assistant"), assistant: assistantInfo }),
  /** Keep the Mac awake until then (epoch ms), or let it sleep now with null
   *  (0.16). Hosts older than 0.16 refuse it as malformed: offer it only after
   *  an `awake` frame came. */
  z.object({ type: z.literal("setAwake"), until: z.number().int().nullable() }),
  /** Replace the daily keep-awake times (0.16). */
  z.object({ type: z.literal("setAwakeSchedule"), schedule: awakeSchedule }),
  z.object({ type: z.literal("ping") }),
]);
export type ClientFrame = z.infer<typeof clientFrame>;

// ---------------------------------------------------------------- host → device

export type ServerFrame =
  /** Sent the moment a socket opens; nothing else is accepted until it is answered. */
  | {
      type: "challenge";
      protocol: number;
      nonce: string;
      hostName: string;
      paired: boolean;
    }
  | {
      type: "ready";
      deviceId: string;
      name: string;
      sessions: CompanionSession[];
      /** a `submit` may carry pictures; unset on an older host */
      takesImages?: boolean;
      /** knows `close`; unset on an older host (0.22) */
      closesTabs?: boolean;
    }
  | { type: "error"; code: CompanionErrorCode; message: string }
  | { type: "sessions"; sessions: CompanionSession[] }
  /** One session changed — sent instead of the whole list. */
  | { type: "session"; session: CompanionSession }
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
  | { type: "screen"; tabId: string; rows: string[]; at: number }
  | { type: "prompt"; prompt: PendingPrompt }
  | {
      type: "promptResolved";
      promptId: string;
      tabId: string;
      outcome: PromptOutcome;
    }
  /** A submitted prompt is waiting for the session to stop holding a dialog. */
  | { type: "submitQueued"; tabId: string; position: number }
  /** A queued prompt has now gone through. */
  | { type: "submitDelivered"; tabId: string }
  /** `remember` wrote a rule (or could not). */
  | { type: "ruleAdded"; tabId: string; rule: string; added: boolean }
  /** The user asked, from a session, for an assistant device (Claudia) to look
   *  into something: `status` is that session's state, `waiting` every session
   *  waiting on the user, `board` the Work board items that need them (in
   *  `board`). Devices that don't know it ignore it. */
  | { type: "ask"; ask: AskKind; tabId: string; board?: BoardDigestItem[] }
  /** Answers `board`. */
  | { type: "board"; items: BoardItem[] }
  /** Answers `projects`. */
  | { type: "projects"; projects: ProjectInfo[] }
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
  | { type: "foundSessions"; requestId?: string; sessions: SessionMatch[] }
  /** The assistants on the host now: on sign-in and whenever that changes (0.13). */
  | { type: "assistants"; assistants: AssistantInfo[] }
  /** Where the user is on the host (0.14), sent to assistant devices on change:
   *  the tab in front of the focused claude-term window (null when none has focus),
   *  and whether they are typing in it. Never what they type. */
  | { type: "presence"; tabId: string | null; typing: boolean }
  /** Until when the Mac is kept awake, and the daily times that set it (0.16):
   *  on sign-in and whenever either changes. */
  | { type: "awake"; awake: AwakeState }
  /** The user wants assistants silent until they say otherwise (0.19). */
  | { type: "quiet"; quiet: boolean }
  | { type: "pong" };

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
    ci: { state: string; name: string } | null;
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

// ---------------------------------------------------------------- Claudia

/** Her app on the Mac, for the host to start and stop her. */
export const CLAUDIA_APP_ID = "nl.mendrix.claudeterm.claudia";

/** Her phone link's port when the host doesn't say (hosts older than 0.13). */
export const CLAUDIA_DEFAULT_PORT = 7437;

/** Her phone link's own protocol, checked when a phone signs in. */
export const CLAUDIA_LINK_PROTOCOL = 1;

/** What a phone signs for her phone link; not AUTH_CONTEXT, so it can't be replayed there. */
export const CLAUDIA_AUTH_CONTEXT = "claudia/phone/auth/v1";

/** The exact text a phone signs to sign in to her phone link. */
export const claudiaAuthPayload = (nonce: string, deviceId: string): string =>
  `${CLAUDIA_AUTH_CONTEXT}\n${nonce}\n${deviceId}`;

/**
 * The messages between the companion app and her page. Bumped when either could
 * not understand the other; her `page` call says which one the page speaks.
 */
export const CLAUDIA_BRIDGE_VERSION = 1;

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
export type ClaudiaLinkServerFrame =
  | { type: "challenge"; nonce: string; protocol: number }
  | { type: "ready"; name: string }
  | { type: "refused"; code: string }
  | { type: "result"; id: number; result?: unknown; error?: string; bytes?: boolean }
  | { type: "event"; name: string; [key: string]: unknown };

export type ClaudiaLinkClientFrame =
  | { type: "auth"; deviceId: string; signature: string; protocol: number }
  | { type: "call"; id: number; method: string; params?: unknown; bytes?: boolean };

/** A binary frame: the call id, then the bytes. */
export function packBytes(id: number, bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + bytes.byteLength);
  new DataView(out.buffer).setUint32(0, id);
  out.set(bytes, 4);
  return out;
}

export function unpackBytes(frame: Uint8Array): { id: number; bytes: Uint8Array } | null {
  if (frame.byteLength < 4) return null;
  const id = new DataView(frame.buffer, frame.byteOffset, 4).getUint32(0);
  return { id, bytes: frame.subarray(4) };
}

export type CompanionErrorCode =
  | "protocol"
  | "unauthenticated"
  | "bad-pairing-code"
  | "bad-signature"
  | "unknown-device"
  | "no-such-session"
  | "no-transcript"
  | "no-screen"
  | "no-such-prompt"
  | "undeliverable"
  | "malformed"
  /** `openSession` could not start one; `message` says why */
  | "not-started";

const MAX_FRAME_CHARS = 64_000;
/** The largest frame there is: a prompt with all its pictures. */
export const MAX_IMAGE_FRAME_CHARS = MAX_FRAME_CHARS + MAX_PROMPT_IMAGES * MAX_IMAGE_CHARS;

/** Parse an untrusted frame. Returns null rather than throwing on anything odd. */
export function parseClientFrame(raw: string): ClientFrame | null {
  if (raw.length > MAX_IMAGE_FRAME_CHARS) return null;
  try {
    const result = clientFrame.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    const frame = result.data;
    const big = raw.length > MAX_FRAME_CHARS;
    return big && !(frame.type === "submit" && frame.images) ? null : frame;
  } catch {
    return null;
  }
}
