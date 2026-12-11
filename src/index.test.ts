import { describe, expect, it } from "vitest";
import {
  AUTH_CONTEXT,
  CLAUDIA_AUTH_CONTEXT,
  claudiaAuthPayload,
  clientFrame,
  companionSession,
  conversationTurn,
  CONVERSATION_WINDOW,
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
