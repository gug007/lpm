import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const screen = vi.hoisted(() => ({ rows: [] as string[], onKey: (_key: string) => {} }));
const sendTerminalInput = vi.hoisted(() => vi.fn(async (_id: string, key: string) => screen.onKey(key)));
vi.mock("./agentScreen", async () => {
  const { agentInput } = await import("./rewindScreen");
  return {
    screenRows: () => screen.rows,
    heldInput: () => agentInput(screen.rows),
    sleep: () => Promise.resolve(),
    until: async <T,>(read: () => T | null | undefined | false, within: number) => {
      for (let waited = 0; waited <= within; waited += 60) {
        const value = read();
        if (value) return value;
        await vi.advanceTimersByTimeAsync(60);
      }
      return null;
    },
  };
});
vi.mock("../terminal-io", () => ({ sendTerminalInput }));

const { noteHandedBack, samePrompt, showsSent, subscribeHandedBack, takeBackPrompt } = await import("./takeBack");

const RULE = "─".repeat(80);
const box = (input: string, mode = "⏵⏵ bypass permissions on") => ["⏺ Bash(npm test)", "  ⎿  Interrupted · What should Claude do instead?", RULE, input, RULE, `  ${mode}`];
const typed = () => sendTerminalInput.mock.calls.map(([, key]) => key);

/** Claude Code's box in vim mode, holding `rows`, which Esc doesn't empty. */
function vim(rows: string[], typing: boolean) {
  const left = [...rows];
  const draw = () => (screen.rows = box(`❯ ${left[0] ?? ""}`, typing ? "-- INSERT -- ⏸ manual mode on" : "⏸ manual mode on"));
  draw();
  screen.onKey = (key) => {
    if (key === "\x1b") typing = false;
    for (const run of key.match(typing ? /\x15/g : /\x15\x0b/g) ?? []) if (run) left.pop();
    draw();
  };
}

beforeEach(() => void vi.useFakeTimers());

afterEach(() => {
  vi.useRealTimers();
  sendTerminalInput.mockClear();
  screen.rows = [];
  screen.onKey = () => {};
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
    screen.onKey = () => void (typed().length === 2 && (screen.rows = box("❯ ")));
    await expect(takeBackPrompt("t1", sent)).resolves.toEqual(sent);
    expect(typed()).toEqual(["\x1b", "\x1b"]);
  });

  it("empties it in vim mode, where Esc doesn't, and stays ready to type", async () => {
    vim(["fix the typo in readme", "and the changelog"], true);
    await expect(takeBackPrompt("t1", sent)).resolves.toEqual(sent);
    expect(typed().join("")).toMatch(/^\x15+$/);
    expect(screen.rows).toEqual(box("❯ ", "-- INSERT -- ⏸ manual mode on"));
  });

  it("empties it in vim mode with Esc pressed before, too", async () => {
    vim(["fix the typo in readme", "and the changelog"], false);
    await expect(takeBackPrompt("t1", sent)).resolves.toEqual(sent);
    expect(typed().slice(0, 2)).toEqual(["\x1b", "\x1b"]);
    expect(screen.rows).toEqual(box("❯ ", "⏸ manual mode on"));
  });

  it("leaves what's written in the box since", async () => {
    screen.rows = box("❯ fix the typo in readme");
    screen.onKey = () => void (typed().length === 2 && (screen.rows = box("❯ run the tests")));
    await expect(takeBackPrompt("t1", sent)).resolves.toEqual(sent);
    expect(typed()).toEqual(["\x1b", "\x1b"]);
  });

  it("leaves an empty input and anything else in it alone", async () => {
    screen.rows = box("❯ ");
    await expect(takeBackPrompt("t1", sent)).resolves.toBeNull();
    screen.rows = box('❯ Try "how do I log an error?"');
    await expect(takeBackPrompt("t1", sent)).resolves.toBeNull();
    expect(sendTerminalInput).not.toHaveBeenCalled();
  });
});

describe("a stop that takes its time", () => {
  const sent = { text: "fix the typo in readme", images: {} };
  const handedBackAfter = (ms: number) => void setTimeout(() => (screen.rows = box("❯ fix the typo in readme")), ms);

  it("is waited for while it lands", async () => {
    screen.rows = box("❯ ");
    handedBackAfter(7000);
    await expect(takeBackPrompt("t1", sent, () => "landing")).resolves.toEqual(sent);
  });

  it("isn't once it landed, or another prompt went out", async () => {
    screen.rows = box("❯ ");
    handedBackAfter(4000);
    await expect(takeBackPrompt("t1", sent)).resolves.toBeNull();
    await vi.advanceTimersByTimeAsync(4000);
    await expect(takeBackPrompt("t1", sent, () => "past")).resolves.toBeNull();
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
