import { describe, expect, it } from "vitest";
import { speechPieces } from "./speechPieces";

const pieces = (text: string, max?: number) => speechPieces(text, max).map((p) => text.slice(p.start, p.end));

describe("speechPieces", () => {
  it("starts with the first sentence alone so the voice starts soon", () => {
    const text = "First. Second one here. Third one too.";
    expect(pieces(text)).toEqual(["First.", "Second one here. Third one too."]);
  });

  it("packs the first sentence with the rest where a soon start doesn't matter", () => {
    const text = "First.\nSecond one here. Third one too.";
    expect(speechPieces(text, 24, false).map((p) => text.slice(p.start, p.end))).toEqual([
      "First.\nSecond one here.",
      "Third one too.",
    ]);
  });

  it("keeps whole sentences together up to the limit", () => {
    const text = "One. Two two. Three three. Four four four.";
    expect(pieces(text, 21)).toEqual(["One.", "Two two. Three three.", "Four four four."]);
  });

  it("ends a sentence at a line break too", () => {
    expect(pieces("Heading\nA line\nAnother", 8)).toEqual(["Heading", "A line", "Another"]);
  });

  it("cuts a sentence longer than the limit at a space", () => {
    const text = "word ".repeat(30).trim();
    const out = speechPieces(text, 40);
    expect(out.length).toBeGreaterThan(3);
    for (const p of out) {
      expect(p.end - p.start).toBeLessThanOrEqual(40);
      expect(text[p.start]).not.toBe(" ");
    }
  });

  it("covers every word once, in order", () => {
    const text = "Alpha beta. Gamma? Delta!\nEpsilon zeta eta. Theta.";
    const joined = pieces(text, 25).join(" ");
    expect(joined.split(/\s+/)).toEqual(text.split(/\s+/));
  });

  it("has nothing for blank text", () => {
    expect(speechPieces("  \n ")).toEqual([]);
  });
});
