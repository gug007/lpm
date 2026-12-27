import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { UndoFile } from "./undoTurn";
import { UndoTurnFiles } from "./UndoTurnFiles";

const file = (path: string, over: Partial<UndoFile> = {}): UndoFile => ({ path, added: 1, removed: 0, ...over });
const rows = (files: UndoFile[], total = files.length) =>
  [...renderToStaticMarkup(<UndoTurnFiles files={files} total={total} />).matchAll(/<li.*?<\/li>/g)].map(([row]) =>
    row.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  );

it("says what happens to each file", () => {
  expect(
    rows([
      file("src/a.ts", { added: 6, removed: 2 }),
      file("src/new.ts", { created: true }),
      file("src/gone.ts", { deleted: true }),
      file("pic.png", { added: 0 }),
    ]),
  ).toEqual(["a.ts +6 −2", "new.ts Deleted", "gone.ts Restored", "pic.png"]);
});

it("tells files of one name apart by their folders", () => {
  expect(rows([file("a/index.ts"), file("b/index.ts"), file("b/other.ts")])).toEqual([
    "a/index.ts +1",
    "b/index.ts +1",
    "other.ts +1",
  ]);
});

it("counts the files it doesn't name", () => {
  const six = Array.from({ length: 6 }, (_, i) => file(`${i}.ts`));
  expect(rows(six, 9).at(-1)).toBe("and 3 more files");
  expect(rows(six, 7).at(-1)).toBe("and 1 more file");
  expect(rows(six)).toHaveLength(6);
});
