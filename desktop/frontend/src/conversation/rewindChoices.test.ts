import { describe, expect, it } from "vitest";
import { rewindChoices, rewindsTo } from "./rewindChoices";
import type { ConversationItem } from "./types";

const prompt = (id: string, text: string): ConversationItem => ({ id, kind: "prompt", text });
const edit = (id: string, path: string): ConversationItem => ({ id, kind: "tool", what: "edit", verb: "Edit", state: "done", path });

describe("rewindChoices", () => {
  it("lists the prompts newest first, with the files changed since each", () => {
    const items = [
      prompt("p1", "Add a cart"),
      edit("e1", "src/cart.ts"),
      prompt("p2", "/compact"),
      prompt("p3", "! npm test"),
      edit("e2", "src/cart.ts"),
      edit("e3", "src/total.ts"),
      prompt("p4", "Ship it"),
    ];
    expect(rewindChoices(items).map(({ item, changed }) => [item.id, changed])).toEqual([
      ["p4", 0],
      ["p3", 2],
      ["p1", 2],
    ]);
  });

  it("leaves out Claude's own commands, not a prompt that starts with a path", () => {
    expect(rewindsTo("/model opus")).toBe(false);
    expect(rewindsTo("/plugin:skill args")).toBe(false);
    expect(rewindsTo("/src/cart.ts is broken")).toBe(true);
    expect(rewindsTo("  ")).toBe(false);
  });
});
