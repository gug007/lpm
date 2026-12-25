import { describe, expect, it } from "vitest";
import { conversationRows } from "./rows";
import { markSharedNames } from "./sharedNames";
import type { ConversationItem, PromptItem, ToolItem } from "./types";

const edit = (id: string, path: string, what: ToolItem["what"] = "edit"): ToolItem => ({
  id,
  kind: "tool",
  what,
  verb: "Edited",
  subject: path.slice(path.lastIndexOf("/") + 1),
  path,
  state: "done",
});
const sharing = (items: ConversationItem[]) =>
  items.flatMap((item) => (item.kind === "tool" && item.sharesName ? [item.id] : []));

describe("markSharedNames", () => {
  it("marks the edits whose files share a name", () => {
    const turn = [edit("a", "/w/app/page.tsx"), edit("b", "/w/app/layout.tsx"), edit("c", "/w/app/blog/page.tsx")];
    expect(sharing(markSharedNames(turn))).toEqual(["a", "c"]);
  });

  it("leaves one file edited twice, and a file only read, alone", () => {
    const turn = [edit("a", "/w/app/page.tsx"), edit("b", "/w/app/page.tsx"), edit("c", "/w/blog/page.tsx", "read")];
    expect(markSharedNames(turn)).toBe(turn);
  });

  it("gives the same marked copy each time, so a row isn't drawn again", () => {
    const turn = [edit("a", "/w/app/page.tsx"), edit("c", "/w/app/blog/page.tsx")];
    const first = markSharedNames(turn);
    expect(markSharedNames([...turn, edit("d", "/w/x.ts")])[0]).toBe(first[0]);
  });

  it("goes turn by turn", () => {
    const prompt = (id: string) => ({ id, kind: "prompt", text: "go" }) as PromptItem;
    const rows = conversationRows(
      [prompt("p1"), edit("a", "/w/app/page.tsx"), prompt("p2"), edit("c", "/w/app/blog/page.tsx")],
      false,
    );
    expect(JSON.stringify(rows)).not.toContain("sharesName");
  });
});
