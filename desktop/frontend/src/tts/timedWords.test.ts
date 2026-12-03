import { describe, expect, it } from "vitest";
import { estimateTimes, estimateWithPauses, timesFromTokens, wordAt, wordsIn } from "./timedWords";

const words = (text: string) => wordsIn(text, 0, text.length);
const said = (text: string, timed: { start: number; end: number }[]) => timed.map((w) => text.slice(w.start, w.end));

describe("wordsIn", () => {
  it("finds the words within the range only", () => {
    const text = "One two. Three four";
    expect(said(text, wordsIn(text, 4, 14))).toEqual(["two.", "Three"]);
  });
});

describe("timesFromTokens", () => {
  it("gives each word the start of its first token", () => {
    const text = "I don't know, really.";
    const timed = timesFromTokens(text, words(text), [
      ["I", 0.1, 0.2],
      ["do", 0.2, 0.3],
      ["n't", 0.3, 0.4],
      ["know", 0.4, 0.6],
      [",", 0.6, 0.65],
      ["really", 0.8, 1.1],
      [".", 1.1, 1.2],
    ])!;
    expect(timed.map((w) => [text.slice(w.start, w.end), w.at])).toEqual([
      ["I", 0.1],
      ["don't", 0.2],
      ["know,", 0.4],
      ["really.", 0.8],
    ]);
  });

  it("shares the time between known words with the ones no token reached", () => {
    const text = "alpha beta gamma delta";
    const timed = timesFromTokens(text, words(text), [
      ["alpha", 0, 0.5],
      ["delta", 1.5, 2],
    ])!;
    expect(timed.map((w) => w.at)[0]).toBe(0);
    expect(timed[1].at).toBeGreaterThan(0);
    expect(timed[2].at).toBeGreaterThan(timed[1].at);
    expect(timed[3].at).toBe(1.5);
  });

  it("skips tokens that aren't in the text instead of jumping ahead", () => {
    const text = "one two three";
    const timed = timesFromTokens(text, words(text), [
      ["one", 0, 0.2],
      ["zebra", 0.2, 0.4],
      ["two", 0.4, 0.6],
      ["three", 0.6, 0.9],
    ])!;
    expect(timed.map((w) => w.at)).toEqual([0, 0.4, 0.6]);
  });

  it("is null when nothing could be placed", () => {
    const text = "one two";
    expect(timesFromTokens(text, words(text), [["zzz", 0, 1]])).toBeNull();
    expect(timesFromTokens(text, words(text), [])).toBeNull();
  });
});

describe("estimateTimes", () => {
  it("spreads the words over the span in order", () => {
    const text = "A short sentence, then a much longer conclusion.";
    const timed = estimateTimes(text, words(text), 0.2, 3.2);
    expect(timed[0].at).toBe(0.2);
    for (let i = 1; i < timed.length; i++) expect(timed[i].at).toBeGreaterThan(timed[i - 1].at);
    expect(timed[timed.length - 1].at).toBeLessThan(3.2);
  });

  it("gives longer words and pauses more time", () => {
    const text = "a extraordinarily b, c d";
    const timed = estimateTimes(text, words(text), 0, 10);
    const gap = (i: number) => timed[i + 1].at - timed[i].at;
    expect(gap(1)).toBeGreaterThan(gap(0));
    expect(gap(2)).toBeGreaterThan(gap(3));
  });
});

describe("wordAt", () => {
  const timed = [
    { start: 0, end: 1, at: 0.5 },
    { start: 2, end: 3, at: 1 },
    { start: 4, end: 5, at: 2 },
  ];

  it("is the last word to have started", () => {
    expect(wordAt(timed, 1.5)!.start).toBe(2);
    expect(wordAt(timed, 2)!.start).toBe(4);
    expect(wordAt(timed, 9)!.start).toBe(4);
  });

  it("is the first word before any has started", () => {
    expect(wordAt(timed, 0)!.start).toBe(0);
    expect(wordAt([], 1)).toBeNull();
  });
});

describe("estimateWithPauses", () => {
  const text = "Regenerated the reference from the routes, authentication now documents auth, webhooks get a page.";

  it("starts the word after a comma where the pause after it ends", () => {
    const timed = estimateWithPauses(text, words(text), [0, 7], [
      [2.4, 2.7],
      [4.6, 4.9],
    ]);
    const at = (word: string) => timed.find((w) => text.slice(w.start, w.end) === word)!.at;
    expect(at("authentication")).toBe(2.7);
    expect(at("webhooks")).toBe(4.9);
    expect(at("routes,")).toBeLessThan(2.4);
    for (let i = 1; i < timed.length; i++) expect(timed[i].at).toBeGreaterThan(timed[i - 1].at);
  });

  it("leaves a pause nowhere near a comma out", () => {
    const plain = estimateTimes(text, words(text), 0, 7);
    expect(estimateWithPauses(text, words(text), [0, 7], [[0.3, 0.45]])).toEqual(plain);
  });

  it("is the plain estimate without pauses", () => {
    expect(estimateWithPauses(text, words(text), [1, 6], [])).toEqual(estimateTimes(text, words(text), 1, 6));
  });
});
