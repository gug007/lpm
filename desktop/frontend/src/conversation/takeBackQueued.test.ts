import { afterEach, describe, expect, it, vi } from "vitest";

const RULE = "─".repeat(60);
const HISTORY = `─── History 3/3 ${"─".repeat(40)}`;
const screen = vi.hoisted(() => ({ rows: [] as string[], onKey: (_key: string) => {} }));
const typeAgain = vi.hoisted(() => vi.fn((_id: string, _input: string | string[]) => true));
vi.mock("./agentScreen", async () => {
  const { agentInput, agentInputText } = await import("./rewindScreen");
  return {
    screenRows: () => screen.rows,
    heldInput: () => agentInput(screen.rows),
    heldInputText: () => agentInputText(screen.rows),
    isDelivering: () => false,
    sleep: () => Promise.resolve(),
    until: async <T,>(read: () => T | null | undefined | false) => read() || null,
  };
});
vi.mock("../store/terminalTargets", () => ({ typeAgain }));
vi.mock("../terminal-io", () => ({
  sendTerminalInput: async (_id: string, key: string) => {
    sent.push(key);
    screen.onKey(key);
  },
}));

const { holdsQueued, takeBackQueued } = await import("./takeBackQueued");

const sent: string[] = [];
const box = (rows: string[], rule = RULE) => ["✳ Fixing links…", rule, `❯ ${rows[0] ?? ""}`, ...rows.slice(1).map((row) => `  ${row}`), RULE, "  ⏵⏵ auto mode on"];
const UP = "\x1b[A";
const CLEAR = "\x15";

/** Claude Code with `queue` waiting and `last` sent before. */
function claude(queue: string[], last = "Fix the links") {
  screen.rows = box([]);
  screen.onKey = (key) => {
    if (key === UP) screen.rows = queue.length > 0 ? box(queue) : box([last], HISTORY);
    else if (key.startsWith(CLEAR) || key === "\x1b[B" || key === "\r" || key === "\x13") screen.rows = box([]);
  };
}

afterEach(() => {
  sent.length = 0;
  typeAgain.mockClear();
});

describe("takeBackQueued", () => {
  it("empties Claude's box of the message it takes back, never with Esc", async () => {
    claude(["Leave the deploy guide alone"]);
    await expect(takeBackQueued("t1", [{ text: "Leave the deploy guide alone" }], 0)).resolves.toBe("taken");
    expect(sent[0]).toBe(UP);
    expect(sent[1]).toMatch(/^\x15+$/);
    expect(sent).not.toContain("\x1b");
    expect(typeAgain).not.toHaveBeenCalled();
  });

  it("types the others in again, in their order and with their pictures", async () => {
    claude(["Skip the tests", "[Image #1] like this", "Then push"]);
    const queued = [{ text: "Skip the tests" }, { text: "like this", parts: ["/tmp/a.png", " like this"] }, { text: "Then push" }];
    await expect(takeBackQueued("t1", queued, 0)).resolves.toBe("taken");
    expect(typeAgain.mock.calls).toEqual([["t1", ["/tmp/a.png", " like this"]], ["t1", "Then push"]]);
  });

  it("leaves a message Claude has read, and its history, as they were", async () => {
    claude([], "Leave the deploy guide alone");
    await expect(takeBackQueued("t1", [{ text: "Leave the deploy guide alone" }], 0)).resolves.toBe("read");
    expect(sent).toEqual([UP, "\x1b[B"]);
    expect(screen.rows).toEqual(box([]));
  });

  it("queues everything again when something it doesn't know waits too", async () => {
    claude(["Typed in the terminal", "Leave the deploy guide alone"]);
    await expect(takeBackQueued("t1", [{ text: "Leave the deploy guide alone" }], 0)).resolves.toBe("mixed");
    expect(sent).toEqual([UP, "\r"]);
  });

  it("presses nothing while a question is where Claude's box was", async () => {
    screen.rows = ["Do you want to proceed?", "❯ 1. Yes", "  2. No"];
    await expect(takeBackQueued("t1", [{ text: "Leave the deploy guide alone" }], 0)).resolves.toBe("covered");
    expect(sent).toEqual([]);
  });

  it("sets aside what was typed in the terminal first", async () => {
    claude(["Leave the deploy guide alone"]);
    screen.rows = box(["half a thought"]);
    await expect(takeBackQueued("t1", [{ text: "Leave the deploy guide alone" }], 0)).resolves.toBe("taken");
    expect(sent.slice(0, 2)).toEqual(["\x13", UP]);
  });
});

describe("holdsQueued", () => {
  it("reads wrapped rows, pictures and long pastes as the messages they were", () => {
    expect(holdsQueued("fix the typo in\nthe readme (please)", [{ text: "fix the typo in the readme (please)" }])).toBe(true);
    expect(holdsQueued("[Image #2] what is this", [{ text: "what is this" }])).toBe(true);
    expect(holdsQueued("Read this\n[Pasted text #1 +9 lines]", [{ text: "Read this" }, { text: "a\nb\nc" }])).toBe(true);
  });

  it("tells another message, one missing and one more apart", () => {
    expect(holdsQueued("fix the tests", [{ text: "fix the typo" }])).toBe(false);
    expect(holdsQueued("fix the typo", [{ text: "fix the typo" }, { text: "then push" }])).toBe(false);
    expect(holdsQueued("fix the typo\n[Pasted text #1 +9 lines]", [{ text: "fix the typo" }])).toBe(false);
  });
});
