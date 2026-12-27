import { describe, expect, it } from "vitest";
import { rowExcerpt, wholePrompt, type RowPiece } from "./historyExcerpt";

const drawn = (piece: RowPiece, i: number) => {
  if (piece.kind === "gap") return i === 0 ? "… " : " … ";
  if (piece.kind === "file") return "{file}";
  if (piece.kind === "image") return `{${piece.index}${piece.match ? "*" : ""}}`;
  return piece.match ? `<${piece.text}>` : piece.text;
};
const textOf = (pieces: RowPiece[]) => pieces.map(drawn).join("");
const shown = (...args: Parameters<typeof rowExcerpt>) => textOf(rowExcerpt(...args).pieces);

describe("rowExcerpt", () => {
  const long = `${"word ".repeat(60)}the pricing page`;

  it("shows a prompt from its beginning with no search", () => {
    expect(rowExcerpt("Fix it\nnow", {}, "", null)).toEqual({
      cut: false,
      pieces: [{ kind: "text", text: "Fix it\nnow", match: false }],
    });
  });

  it("marks every word found and keeps the text the row already shows", () => {
    expect(shown("Fix the pricing\npage", {}, "page pricing", null)).toBe("Fix the <pricing>\n<page>");
  });

  it("starts at a word a little before a match further down", () => {
    const { cut } = rowExcerpt(long, {}, "pricing", 50);
    expect([cut, shown(long, {}, "pricing", 50)]).toEqual([true, "… word word word the <pricing> page"]);
  });

  it("puts what surrounds the match on running lines", () => {
    expect(shown(`${"line\n".repeat(60)}the pricing`, {}, "pricing", 30)).toBe("… line the <pricing>");
  });

  it("shows what surrounds each word when they are far apart", () => {
    const text = `Retry the call. ${"word ".repeat(60)}Then verify the signature of it. ${"word ".repeat(60)}`;
    expect(shown(text, {}, "signature retry", 80).slice(0, 69)).toBe(
      "<Retry> the call. word … verify the <signature> of it. word word word",
    );
  });

  it("joins words that are close into one part", () => {
    const text = `${"word ".repeat(60)}the pricing page is wrong`;
    expect(shown(text, {}, "page pricing", 60)).toBe("… word the <pricing> <page> is wrong");
  });

  it("starts near a match beyond what a row ever draws", () => {
    const { cut, pieces } = rowExcerpt(`${"word ".repeat(2000)}pricing`, {}, "pricing", null);
    expect(cut).toBe(true);
    expect(textOf(pieces)).toContain("<pricing>");
  });

  it("draws only the beginning of a very long prompt", () => {
    const { cut, pieces } = rowExcerpt("word ".repeat(20_000), {}, "", null);
    expect(cut).toBe(true);
    expect(textOf(pieces).length).toBeLessThan(2000);
  });

  it("keeps an image's number when the row starts after others", () => {
    const text = `[Image #1] ${"word ".repeat(60)}[Image #2] the pricing`;
    expect(shown(text, { "1": "/a.png", "2": "/b.png" }, "pricing", 50)).toBe("… {2} the <pricing>");
  });

  it("marks an image its token matched, but not a file, whose chip shows its name", () => {
    const images = { "1": "/notes.txt", "2": "/b.png" };
    expect(shown("[Image #1] and [Image #2]", images, "image", null)).toBe("{file} and {1*}");
  });

  it("leaves a token with no image as words", () => {
    expect(shown("see [Image #4]", {}, "image", null)).toBe("see [<Image> #4]");
  });

  it("says where each word is first found, for the row to keep it in view", () => {
    const { pieces } = rowExcerpt("page one, page two, retry", {}, "retry page", null);
    expect(pieces.filter((p) => p.kind === "text" && p.word).map(drawn)).toEqual(["<page>", "<retry>"]);
  });
});

it("draws a whole prompt as it was written, however long", () => {
  const text = `${"line\n".repeat(2000)}the pricing`;
  expect(textOf(wholePrompt(text, {}, "pricing"))).toBe(`${"line\n".repeat(2000)}the <pricing>`);
});
