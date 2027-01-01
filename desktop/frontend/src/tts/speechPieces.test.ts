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
    expect(speechPieces(text, 24, 0).map((p) => text.slice(p.start, p.end))).toEqual([
      "First.\nSecond one here.",
      "Third one too.",
    ]);
  });

  it("gives every sentence its own piece when asked to", () => {
    const text = "One. Two two.\nThree.";
    expect(speechPieces(text, 280, Infinity).map((p) => text.slice(p.start, p.end))).toEqual(["One.", "Two two.", "Three."]);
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

  it.each([
    ["Use a small library, e.g. React or Vue, i.e. whatever you know."],
    ["Dr. Smith changed approx. 5 files."],
    ["Compare Vite vs. Webpack, tsc, etc. before you pick."],
    ["It's issue No. 42, by J. Doe."],
    ["It took 5 min. to build."],
  ])("keeps the sentence whole in: %s", (text) => {
    expect(speechPieces(text, 280, Infinity)).toEqual([{ start: 0, end: text.length }]);
  });

  it("keeps a list's number with what it numbers", () => {
    const text = "1. Open the file. 2. Save it.\n10. Done.";
    expect(speechPieces(text, 280, Infinity).map((p) => text.slice(p.start, p.end))).toEqual([
      "1. Open the file.",
      "2. Save it.",
      "10. Done.",
    ]);
  });

  it("still ends a sentence at a word that only looks like one of those", () => {
    const text = "It took 50 ms. Did it pass? No. That took 5 min. Then... It uses npm, etc. Next one.\nSee e.g.\nThis.";
    expect(speechPieces(text, 280, Infinity).map((p) => text.slice(p.start, p.end))).toEqual([
      "It took 50 ms.",
      "Did it pass?",
      "No.",
      "That took 5 min.",
      "Then...",
      "It uses npm, etc.",
      "Next one.",
      "See e.g.",
      "This.",
    ]);
  });

  it("has nothing for blank text", () => {
    expect(speechPieces("  \n ")).toEqual([]);
  });
});
