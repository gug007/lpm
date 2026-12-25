import { describe, expect, it } from "vitest";
import { phraseRanges, rowExcerpt } from "./historyExcerpt";

const textOf = (e: ReturnType<typeof rowExcerpt>) =>
  e.pieces.map((p) => (p.kind === "text" ? (p.match ? `<${p.text}>` : p.text) : p.kind === "image" ? `{${p.index}${p.match ? "*" : ""}}` : "{file}")).join("");

describe("phraseRanges", () => {
  it("finds the search as one phrase, as the history query does", () => {
    expect(phraseRanges("Fix the pricing page, then pricing", " Pricing ")).toEqual([[8, 15], [27, 34]]);
    expect(phraseRanges("the pricing of the page", "pricing page")).toEqual([]);
  });

  it("tells capitals apart only outside A–Z", () => {
    expect(phraseRanges("ÉTÉ", "été")).toEqual([]);
    expect(phraseRanges("İ pricing", "PRICING")).toEqual([[2, 9]]);
  });

  it("finds nothing for an empty search", () => {
    expect(phraseRanges("anything", "  ")).toEqual([]);
  });
});

describe("rowExcerpt", () => {
  const long = `${"word ".repeat(60)}the pricing page`;

  it("shows a prompt from its beginning with no search", () => {
    expect(rowExcerpt("Fix it\nnow", {}, "", null)).toEqual({
      cut: false,
      pieces: [{ kind: "text", text: "Fix it\nnow", match: false }],
    });
  });

  it("marks a match and keeps the text the row already shows", () => {
    const e = rowExcerpt("Fix the pricing\npage", {}, "pricing", null);
    expect([e.cut, textOf(e)]).toEqual([false, "Fix the <pricing>\npage"]);
  });

  it("starts at a word a little before a match further down", () => {
    const e = rowExcerpt(long, {}, "pricing", 20);
    expect([e.cut, textOf(e)]).toEqual([true, "word word word the <pricing> page"]);
  });

  it("puts what surrounds the match on running lines", () => {
    expect(textOf(rowExcerpt(`${"line\n".repeat(60)}the pricing`, {}, "pricing", 12))).toBe("line the <pricing>");
  });

  it("starts near a match beyond what a row ever draws", () => {
    const e = rowExcerpt(`${"word ".repeat(2000)}pricing`, {}, "pricing", null);
    expect(e.cut).toBe(true);
    expect(textOf(e)).toContain("<pricing>");
  });

  it("draws only the beginning of a very long prompt", () => {
    expect(textOf(rowExcerpt("word ".repeat(20_000), {}, "", null)).length).toBeLessThan(2000);
  });

  it("keeps an image's number when the row starts after others", () => {
    const text = `[Image #1] ${"word ".repeat(60)}[Image #2] the pricing`;
    const e = rowExcerpt(text, { "1": "/a.png", "2": "/b.png" }, "pricing", 20);
    expect(textOf(e)).toBe("{2} the <pricing>");
  });

  it("marks an image its token matched, but not a file, whose chip shows its name", () => {
    const images = { "1": "/notes.txt", "2": "/b.png" };
    expect(textOf(rowExcerpt("[Image #1] and [Image #2]", images, "image", null))).toBe("{file} and {1*}");
  });

  it("leaves a token with no image as words", () => {
    expect(textOf(rowExcerpt("see [Image #4]", {}, "image", null))).toBe("see [<Image> #4]");
  });
});
