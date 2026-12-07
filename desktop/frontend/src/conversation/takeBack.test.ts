import { afterEach, describe, expect, it, vi } from "vitest";

const screen = vi.hoisted(() => ({ rows: [] as string[] }));
const sendTerminalInput = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("./agentScreen", async () => {
  const { agentInput } = await import("./rewindScreen");
  return {
    screenRows: () => screen.rows,
    heldInput: () => agentInput(screen.rows),
    sleep: () => Promise.resolve(),
    until: async <T,>(read: () => T | null | undefined | false) => read() || null,
  };
});
vi.mock("../terminal-io", () => ({ sendTerminalInput }));

const { noteHandedBack, samePrompt, showsSent, subscribeHandedBack, takeBackPrompt } = await import("./takeBack");

const RULE = "─".repeat(80);
const box = (input: string) => ["⏺ Bash(npm test)", "  ⎿  Interrupted · What should Claude do instead?", RULE, input, RULE, "  ⏵⏵ bypass permissions on"];

afterEach(() => {
  sendTerminalInput.mockClear();
  screen.rows = [];
});

describe("showsSent", () => {
  it("matches the prompt's first row, a wrapped row and Claude's own labels", () => {
    expect(showsSent("fix the typo in readme", "fix the typo in readme")).toBe(true);
    expect(showsSent("fix the typo in", "fix the typo in readme\nand the changelog")).toBe(true);
    expect(showsSent("[Pasted text #2 +14 lines]", "line 1\nline 2")).toBe(true);
    expect(showsSent("[Image #3] what is this", "[Image #1] what is this")).toBe(true);
  });

  it("doesn't take a placeholder or another prompt for it", () => {
    expect(showsSent('Try "how do I log an error?"', "fix the typo in readme")).toBe(false);
    expect(showsSent("fix the tests", "fix the typo in readme")).toBe(false);
  });
});

describe("takeBackPrompt", () => {
  const sent = { text: "fix the typo in readme", images: {} };

  it("empties Claude's input and returns the prompt it put back", async () => {
    screen.rows = box("❯ fix the typo in readme");
    await expect(takeBackPrompt("t1", sent)).resolves.toEqual(sent);
    expect(sendTerminalInput.mock.calls).toEqual([["t1", "\x1b"], ["t1", "\x1b"]]);
  });

  it("leaves an empty input and anything else in it alone", async () => {
    screen.rows = box("❯ ");
    await expect(takeBackPrompt("t1", sent)).resolves.toBeNull();
    screen.rows = box('❯ Try "how do I log an error?"');
    await expect(takeBackPrompt("t1", sent)).resolves.toBeNull();
    expect(sendTerminalInput).not.toHaveBeenCalled();
  });
});

describe("samePrompt", () => {
  it("reads the chat's prompt as sent, without the images' marks and cut short", () => {
    expect(samePrompt("what is this", "[Image #1] what is this")).toBe(true);
    expect(samePrompt("", "[Image #1] [Image #2]")).toBe(true);
    expect(samePrompt("fix the typo in\nreadme", "fix the typo in readme")).toBe(true);
    expect(samePrompt("fix the typo…", "fix the typo in readme")).toBe(true);
  });

  it("tells another prompt apart", () => {
    expect(samePrompt("fix the typo", "fix the typo in readme")).toBe(false);
    expect(samePrompt("what is this", "[Image #1] what is that")).toBe(false);
  });
});

describe("noteHandedBack", () => {
  it("reaches the chat of that terminal only, while it listens", () => {
    const heard = vi.fn();
    const stop = subscribeHandedBack("t1", heard);
    noteHandedBack("t2", "other");
    noteHandedBack("t1", "fix it");
    noteHandedBack("t1", null);
    stop();
    noteHandedBack("t1", "late");
    expect(heard.mock.calls).toEqual([["fix it"], [null]]);
  });
});
