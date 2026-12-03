import { describe, expect, it } from "vitest";
import { previewedEdit } from "./preview";
import type { ConversationItem, ToolItem } from "./types";

const edit = (id: string, extra: Partial<ToolItem> = {}): ToolItem => ({
  id,
  kind: "tool",
  what: "edit",
  verb: "Edited",
  subject: id,
  path: `/p/${id}`,
  state: "done",
  ...extra,
});

describe("previewedEdit", () => {
  it("is the newest edit since the last prompt", () => {
    const items: ConversationItem[] = [
      edit("old"),
      { id: "p", kind: "prompt", text: "Fix it" },
      edit("a"),
      edit("b"),
      { id: "r", kind: "tool", what: "run", verb: "Ran", subject: "npm test", state: "done" },
      edit("c", { state: "failed" }),
      { id: "t", kind: "text", text: "Done." },
    ];
    expect(previewedEdit(items)).toBe("b");
    expect(previewedEdit(items.slice(0, 2))).toBeUndefined();
    expect(previewedEdit([edit("x", { path: undefined })])).toBeUndefined();
  });
});
