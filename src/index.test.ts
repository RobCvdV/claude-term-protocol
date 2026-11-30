import { describe, expect, it } from "vitest";
import {
  clientFrame,
  companionSession,
  conversationTurn,
  CONVERSATION_WINDOW,
  MAX_TURN_CHARS,
  parseClientFrame,
  pendingPrompt,
  promptDecision,
  PROTOCOL_VERSION,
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

describe("constants", () => {
  it("are the ones both ends agree on", () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(MAX_TURN_CHARS).toBe(4_000);
    expect(CONVERSATION_WINDOW).toBe(40);
  });
});
