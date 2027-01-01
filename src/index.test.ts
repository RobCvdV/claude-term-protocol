import { describe, expect, it } from "vitest";
import {
  AUTH_CONTEXT,
  awakeChoices,
  awakeLabel,
  awakeWindowEnd,
  hm,
  NO_AWAKE_SCHEDULE,
  parseHm,
  type AwakeSchedule,
  type AwakeWindow,
  CLAUDIA_AUTH_CONTEXT,
  claudiaAuthPayload,
  clientFrame,
  companionSession,
  conversationTurn,
  CONVERSATION_WINDOW,
  MAX_IMAGE_CHARS,
  MAX_TURN_CHARS,
  packBytes,
  parseClientFrame,
  pendingPrompt,
  promptDecision,
  PROTOCOL_VERSION,
  unpackBytes,
} from "./index";

const auth = {
  type: "auth",
  protocol: PROTOCOL_VERSION,
  deviceId: "device-1234",
  signature: "c2ln",
};

describe("parseClientFrame", () => {
  it("accepts a well-formed frame", () => {
    expect(parseClientFrame(JSON.stringify(auth))).toEqual(auth);
  });

  it("rejects anything it does not recognise, rather than throwing", () => {
    for (const raw of [
      "",
      "not json",
      "{}",
      "[]",
      "null",
      JSON.stringify({ type: "nope" }),
      JSON.stringify({ ...auth, type: "auth", deviceId: "short" }),
    ]) {
      expect(parseClientFrame(raw), raw).toBeNull();
    }
  });

  it("accepts a focus request for a tab", () => {
    const focus = { type: "focus", tabId: "t1" };
    expect(parseClientFrame(JSON.stringify(focus))).toEqual(focus);
    expect(parseClientFrame(JSON.stringify({ type: "focus" }))).toBeNull();
  });

  it("accepts a request to close a tab, which has to name it", () => {
    const close = { type: "close", tabId: "t1" };
    expect(parseClientFrame(JSON.stringify(close))).toEqual(close);
    expect(parseClientFrame(JSON.stringify({ type: "close" }))).toBeNull();
  });

  it("accepts a rename, trimmed, and refuses an empty or overlong name", () => {
    expect(parseClientFrame(JSON.stringify({ type: "rename", tabId: "t1", name: " Planning race " }))).toEqual({
      type: "rename",
      tabId: "t1",
      name: "Planning race",
    });
    for (const name of ["", "   ", "x".repeat(201)]) {
      expect(parseClientFrame(JSON.stringify({ type: "rename", tabId: "t1", name }))).toBeNull();
    }
  });

  it("accepts a session search, an empty query included", () => {
    for (const frame of [
      { type: "findSessions", requestId: "r1", query: "MTX-11635" },
      { type: "findSessions", query: "" },
    ]) {
      expect(parseClientFrame(JSON.stringify(frame))).toEqual(frame);
    }
    expect(parseClientFrame(JSON.stringify({ type: "findSessions" }))).toBeNull();
  });

  it("accepts openSession resuming an ended session", () => {
    const frame = { type: "openSession", sessionId: "22b211ec" };
    expect(parseClientFrame(JSON.stringify(frame))).toEqual(frame);
  });

  it("accepts the assistant requests: board, projects, openSession", () => {
    for (const frame of [
      { type: "board" },
      { type: "projects" },
      { type: "openSession", requestId: "r1", folder: "/src/app", prompt: "Add tests" },
      { type: "openSession", itemId: "MTX-1" },
      { type: "openSession", reuseTabId: "t1", prompt: "Fix the login" },
    ]) {
      expect(parseClientFrame(JSON.stringify(frame))).toEqual(frame);
    }
    expect(parseClientFrame(JSON.stringify({ type: "openSession", folder: "" }))).toBeNull();
  });

  it("accepts a push for the host to pass on, with short, bounded text", () => {
    const notify = { type: "notify", topic: "claudia", id: "n1", title: "Claudia", body: "ai-face may be stuck" };
    expect(parseClientFrame(JSON.stringify(notify))).toEqual(notify);
    expect(parseClientFrame(JSON.stringify({ ...notify, body: "" }))).toBeNull();
    expect(parseClientFrame(JSON.stringify({ ...notify, body: "x".repeat(161) }))).toBeNull();
    expect(parseClientFrame(JSON.stringify({ ...notify, topic: undefined }))).toBeNull();
  });

  it("accepts an assistant saying where phones reach it", () => {
    const assistant = { type: "assistant", assistant: { app: "claudia", port: 7437, version: "0.2.0", channel: "dev" } };
    expect(parseClientFrame(JSON.stringify(assistant))).toEqual(assistant);
    const bad = (a: object) => parseClientFrame(JSON.stringify({ type: "assistant", assistant: { ...assistant.assistant, ...a } }));
    expect(bad({ port: 0 })).toBeNull();
    expect(bad({ port: 70_000 })).toBeNull();
    expect(bad({ channel: "beta" })).toBeNull();
    expect(bad({ app: "" })).toBeNull();
  });

  it("refuses a frame too large to be a real one", () => {
    const huge = JSON.stringify({
      type: "submit",
      tabId: "t1",
      text: "x".repeat(70_000),
    });
    expect(parseClientFrame(huge)).toBeNull();
  });

  it("takes pictures with a prompt, up to their limits", () => {
    const submit = (images: unknown, text = "look"): unknown =>
      parseClientFrame(JSON.stringify({ type: "submit", tabId: "t1", text, images }));
    const png = { type: "image/png", data: "iVBORw0KGgo=" };
    const big = { type: "image/jpeg", data: "A".repeat(MAX_IMAGE_CHARS) };
    expect(submit([png])).toMatchObject({ text: "look", images: [png] });
    expect(submit([big, big, big])).not.toBeNull();
    expect(submit([png, png, png, png])).toBeNull();
    expect(submit([])).toBeNull();
    expect(submit([{ ...big, data: `${big.data}A` }])).toBeNull();
    expect(submit([{ type: "image/svg+xml", data: "AAAA" }])).toBeNull();
    expect(submit([{ type: "image/png", data: "../../etc" }])).toBeNull();
  });

  it("drops unknown properties instead of passing them through", () => {
    const parsed = parseClientFrame(
      JSON.stringify({ ...auth, extra: "ignored" }),
    );
    expect(parsed).not.toHaveProperty("extra");
  });

  it("bounds the fields an attacker controls", () => {
    const long = (n: number): string => "a".repeat(n);
    expect(
      clientFrame.safeParse({ ...auth, deviceId: long(200) }).success,
    ).toBe(false);
    expect(
      clientFrame.safeParse({ type: "submit", tabId: "t", text: "" }).success,
    ).toBe(false);
  });
});

describe("promptDecision", () => {
  it("covers the four things a device can do about a prompt", () => {
    for (const decision of [
      { kind: "allow" },
      { kind: "allow", remember: true },
      { kind: "deny" },
      { kind: "deny", reason: "no thanks" },
      { kind: "respond", text: "Spaces" },
      { kind: "release" },
    ]) {
      expect(
        promptDecision.safeParse(decision).success,
        JSON.stringify(decision),
      ).toBe(true);
    }
  });

  it("requires the text a response is made of", () => {
    expect(promptDecision.safeParse({ kind: "respond" }).success).toBe(false);
  });
});

describe("pendingPrompt", () => {
  it("round-trips a permission prompt", () => {
    const prompt = {
      id: "p1",
      tabId: "t1",
      sessionId: "s1",
      hook: "PermissionRequest",
      kind: "permission",
      toolName: "Bash",
      summary: "mkdir out",
      questions: null,
      plan: null,
      planFilePath: null,
      toolInput: { command: "mkdir out" },
      suggestedRule: "Bash(mkdir *)",
      createdAt: 1,
    };
    expect(pendingPrompt.parse(prompt)).toEqual(prompt);
  });

  it("round-trips a permission the mod asked again", () => {
    const prompt = {
      id: "p2",
      tabId: "t1",
      sessionId: "s1",
      hook: "mod",
      kind: "permission",
      toolName: "Bash",
      summary: "mkdir out",
      questions: null,
      plan: null,
      planFilePath: null,
      toolInput: { command: "mkdir out" },
      suggestedRule: null,
      createdAt: 1,
      reasked: true,
    };
    expect(pendingPrompt.parse(prompt)).toEqual(prompt);
  });

  it("insists the nullable fields are present, so a client need not guess", () => {
    expect(pendingPrompt.safeParse({ id: "p1", tabId: "t1" }).success).toBe(
      false,
    );
  });
});

describe("companionSession", () => {
  const base = {
    tabId: "t1",
    sessionId: "s1",
    folder: "app",
    cwd: "/x/app",
    activity: "busy",
    busySince: 1,
    claudeActive: true,
    branch: null,
    model: null,
    pendingPromptIds: [],
  };

  it("carries what a busy session is doing", () => {
    const doing = {
      word: "Tinkering",
      mode: "tool-use",
      tool: "Bash",
      detail: "npm test",
      steps: 3,
    };
    expect(companionSession.parse({ ...base, doing })).toEqual({
      ...base,
      doing,
    });
  });

  it("carries the work still running outside a turn", () => {
    const running = [
      { kind: "shell", label: "npm run dev", since: 1_700_000_000_000 },
      { kind: "monitor", label: "watch the agent job", since: null },
    ];
    expect(companionSession.parse({ ...base, running })).toEqual({ ...base, running });
  });

  it("carries the session's name, ticket, folders and earlier names", () => {
    const named = {
      ...base,
      title: "Planning race",
      ticket: { key: "MTX-11635", title: "Planning task information race" },
      folders: ["/x/app", "/x/lib"],
      aliases: ["Planning race backport"],
      readOnly: false,
    };
    expect(companionSession.parse(named)).toEqual(named);
    expect(companionSession.parse({ ...base, ticket: null })).toEqual({ ...base, ticket: null });
  });

  it("carries where its work stands", () => {
    const staged = { ...base, stage: "in-review", stageWhy: "PR #12 open, approved" };
    expect(companionSession.parse(staged)).toEqual(staged);
    expect(() => companionSession.parse({ ...base, stage: "napping" })).toThrow();
  });

  it("still reads a session from a host that sends no activity", () => {
    expect(companionSession.parse(base)).toEqual(base);
  });
});

describe("conversationTurn", () => {
  it("carries a tool call's argument and a result's failure", () => {
    const call = { role: "tool", tool: "Bash", arg: "ls", time: null, text: "command: ls" };
    expect(conversationTurn.parse(call)).toEqual(call);
    const out = { role: "tool", result: true, error: true, time: null, text: "boom" };
    expect(conversationTurn.parse(out)).toEqual(out);
  });

  it("still reads a turn from a host that sends neither", () => {
    expect(conversationTurn.safeParse({ role: "tool", time: null, text: "x" }).success).toBe(true);
  });
});

describe("Claudia's phone link", () => {
  it("packs bytes behind their call id, and unpacks them", () => {
    const packed = packBytes(258, new Uint8Array([7, 8, 9]));
    expect([...packed]).toEqual([0, 0, 1, 2, 7, 8, 9]);
    const unpacked = unpackBytes(packed.subarray(0));
    expect(unpacked?.id).toBe(258);
    expect([...(unpacked?.bytes ?? [])]).toEqual([7, 8, 9]);
    expect(unpackBytes(new Uint8Array([1, 2]))).toBeNull();
  });

  it("signs in with her own context, never claude-term's", () => {
    expect(claudiaAuthPayload("n", "d")).toBe("claudia/phone/auth/v1\nn\nd");
    expect(CLAUDIA_AUTH_CONTEXT).not.toBe(AUTH_CONTEXT);
  });
});

describe("constants", () => {
  it("are the ones both ends agree on", () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(MAX_TURN_CHARS).toBe(4_000);
    expect(CONVERSATION_WINDOW).toBe(40);
  });
});

describe("keep awake", () => {
  const week = (w: AwakeWindow | null, day: number): AwakeSchedule =>
    NO_AWAKE_SCHEDULE.map((x, i) => (i === day ? w : x)) as AwakeSchedule;
  // Monday 14 December 2026
  const mon = (h: number, m = 0): Date => new Date(2026, 11, 14, h, m);

  it("ends a window at its own end, only while inside it", () => {
    const s = week({ from: 9 * 60, to: 18 * 60 }, 1);
    expect(awakeWindowEnd(s, mon(8, 59))).toBeNull();
    expect(awakeWindowEnd(s, mon(9))).toBe(mon(18).getTime());
    expect(awakeWindowEnd(s, mon(17, 59))).toBe(mon(18).getTime());
    expect(awakeWindowEnd(s, mon(18))).toBeNull();
    expect(awakeWindowEnd(s, new Date(2026, 11, 15, 10))).toBeNull();
  });

  it("runs a window past midnight into the next day", () => {
    const s = week({ from: 22 * 60, to: 2 * 60 }, 1);
    const tueTwo = new Date(2026, 11, 15, 2).getTime();
    expect(awakeWindowEnd(s, mon(23))).toBe(tueTwo);
    expect(awakeWindowEnd(s, new Date(2026, 11, 15, 1))).toBe(tueTwo);
    expect(awakeWindowEnd(s, new Date(2026, 11, 15, 2))).toBeNull();
  });

  it("reads and writes clock times", () => {
    expect(parseHm("7")).toBe(420);
    expect(parseHm("7:30")).toBe(450);
    expect(parseHm("07.30")).toBe(450);
    expect(parseHm("0730")).toBe(450);
    expect(parseHm("24:00")).toBe(1440);
    expect(parseHm("24:01")).toBeNull();
    expect(parseHm("7:60")).toBeNull();
    expect(parseHm("later")).toBeNull();
    expect(hm(450)).toBe("07:30");
    expect(hm(1440)).toBe("24:00");
  });

  it("names an end time by its day when it is not today", () => {
    expect(awakeLabel(mon(19).getTime(), mon(10))).toBe("19:00");
    expect(awakeLabel(new Date(2026, 11, 15, 2).getTime(), mon(23))).toBe("tomorrow 02:00");
    expect(awakeLabel(new Date(2026, 11, 18, 2).getTime(), mon(23))).toBe("Fri 02:00");
  });

  it("offers spans and the next even hours", () => {
    const labels = awakeChoices(mon(14, 20)).map((c) => c.label);
    expect(labels).toEqual(["1h", "2h", "4h", "16:00", "18:00", "20:00"]);
  });

  it("accepts the keep-awake frames", () => {
    expect(parseClientFrame(JSON.stringify({ type: "setAwake", until: null }))).toEqual({
      type: "setAwake",
      until: null,
    });
    const schedule = week({ from: 540, to: 1080 }, 1);
    expect(parseClientFrame(JSON.stringify({ type: "setAwakeSchedule", schedule }))).toEqual({
      type: "setAwakeSchedule",
      schedule,
    });
    expect(
      parseClientFrame(JSON.stringify({ type: "setAwakeSchedule", schedule: schedule.slice(1) })),
    ).toBeNull();
    expect(
      parseClientFrame(
        JSON.stringify({ type: "setAwakeSchedule", schedule: week({ from: 1500, to: 10 }, 0) }),
      ),
    ).toBeNull();
  });
});
