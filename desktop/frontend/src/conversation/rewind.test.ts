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
  it("counts the files changed since and the later prompts that read the same", () => {
    const items = [
      prompt("p1", "Fix it\nplease"),
      edit("e1", "/a.ts"),
      prompt("p2", "Fix it"),
      edit("e2", "/a.ts"),
      edit("e3", "/b.ts"),
    ];
    expect(rewindPlan(items, "p1")).toEqual({ prompt: "Fix it\nplease", skip: 1, changed: 2 });
    expect(rewindPlan(items, "p2")).toEqual({ prompt: "Fix it", skip: 0, changed: 2 });
    expect(rewindPlan(items, "e1")).toBeNull();
  });
});
