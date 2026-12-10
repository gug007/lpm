import { describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "./types";

vi.mock("../components/InteractivePane", () => ({ interactiveSessions: new Map() }));
vi.mock("../terminal-io", () => ({ sendTerminalInput: vi.fn() }));

const { rewindPlan } = await import("./rewind");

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
