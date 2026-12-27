import { expect, it } from "vitest";
import type { HistoryMessage } from "../../store/messageHistory";
import { foldRepeats } from "./historyRepeats";

const row = (id: string, over: Partial<HistoryMessage> = {}) =>
  ({ id, text: "continue", images: {}, favorite: false, folderId: null, isDraft: false, ...over }) as HistoryMessage;

it("lists a prompt sent on two computers once, where it was last sent", () => {
  const here = row("a", { sends: 3 });
  const there = row("peer-0a1b2c3d-b", { machine: "0a1b2c3d", favorite: true });
  const [folded, ...rest] = foldRepeats([here, row("c", { text: "Other" }), there]);
  expect(rest.map((m) => m.id)).toEqual(["c"]);
  expect(folded).toMatchObject({ id: "a", sends: 4, favorite: true, parts: [here, there] });
});

it("keeps drafts, and prompts with other images, apart", () => {
  const rows = [
    row("a", { machine: "0a1b2c3d" }),
    row("b", { isDraft: true }),
    row("c", { images: { "1": "/shot.png" } }),
  ];
  expect(foldRepeats(rows)).toEqual(rows);
});

it("leaves this computer's own list as it is", () => {
  const rows = [row("a"), row("b")];
  expect(foldRepeats(rows)).toBe(rows);
});
