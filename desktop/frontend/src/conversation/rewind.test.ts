import { describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "./types";

vi.mock("../components/InteractivePane", () => ({ interactiveSessions: new Map() }));
vi.mock("../terminal-io", () => ({ sendMessageEnter: vi.fn(), sendTerminalInput: vi.fn() }));

const { rewindPlan, rewindText } = await import("./rewind");

const prompt = (id: string, text: string): ConversationItem => ({ id, kind: "prompt", text });
const edit = (id: string, path: string): ConversationItem => ({
  id, kind: "tool", what: "edit", verb: "Edited", path, state: "done",
});

describe("rewindPlan", () => {
  it("counts the files changed since and keeps the prompts after it", () => {
    const items = [
      prompt("p1", "Fix it\nplease"),
      edit("e1", "/a.ts"),
      prompt("p2", "Fix it"),
      edit("e2", "/a.ts"),
      edit("e3", "/b.ts"),
    ];
    expect(rewindPlan(items, "p1")).toEqual({
      prompt: "Fix it\nplease",
      later: ["Fix it"],
      changed: 2,
      ran: false,
      paths: ["/a.ts", "/b.ts"],
    });
    expect(rewindPlan(items, "p2")).toEqual({ prompt: "Fix it", later: [], changed: 2, ran: false, paths: ["/a.ts", "/b.ts"] });
    expect(rewindPlan(items, "e1")).toBeNull();
  });

  it("says when commands ran since, which a rewind doesn't undo", () => {
    const ran: ConversationItem = { id: "r1", kind: "tool", what: "run", verb: "Ran", subject: "touch tmp.txt", state: "done" };
    expect(rewindPlan([prompt("p1", "Clean up"), ran], "p1")).toEqual({
      prompt: "Clean up",
      later: [],
      changed: 0,
      ran: true,
      paths: [],
    });
  });

  it("carries lpm's checkpoint of the prompt's turn", () => {
    const items: ConversationItem[] = [{ id: "p1", kind: "prompt", text: "Fix it", checkpoint: "c1" }, edit("e1", "/a.ts")];
    expect(rewindPlan(items, "p1")?.checkpoint).toBe("c1");
  });
});

describe("rewindText", () => {
  const plan = { prompt: "Fix it", later: [], changed: 2, ran: false, paths: ["/a.ts", "/b.ts"] };
  const mine = { ...plan, checkpoint: "c1" };

  it("says what this chat changed goes back, and that others' changes stay", () => {
    expect(rewindText({ ...mine, files: { count: 3, whole: false, others: false } })).toBe(
      "3 files changed since then. lpm puts them back as they were before the prompt, what commands changed included, and Claude forgets everything after it.",
    );
    expect(rewindText({ ...mine, files: { count: 1, whole: false, others: true } })).toBe(
      "1 file changed since then. lpm puts it back as it was before the prompt, what commands changed included, and Claude forgets everything after it. Another agent has worked in this folder since. Its changes stay.",
    );
  });

  it("says when every file goes back, others' changes too", () => {
    expect(rewindText({ ...mine, files: { count: 5, whole: true, others: true } })).toBe(
      "5 files changed since then. lpm puts every file back as it was before the prompt, changes made outside this chat included, and Claude forgets everything after it. Another agent has worked in this folder since. Its changes go too.",
    );
  });

  it("says when the files are back already", () => {
    expect(rewindText({ ...mine, files: { count: 0, whole: false, others: false } })).toBe(
      "Claude forgets everything after the prompt. The files are already back to how they were before it.",
    );
  });

  it("leaves the files to Claude's checkpoints without lpm's", () => {
    expect(rewindText(plan)).toContain("Claude restores them from its checkpoints");
  });
});
