import { describe, expect, it } from "vitest";
import { createTimeline } from "./speechTimeline";

const segment = "Hello there.\nSecond line here.";
const sound = (from: number, to: number) => () => ({ span: [from, to] as [number, number], pauses: [] });
const spokenAt = (line: ReturnType<typeof createTimeline>, clip: number, time: number) => {
  const w = line.wordAt(clip, time);
  return w ? segment.slice(w.start, w.end) : null;
};

describe("createTimeline", () => {
  it("places Kokoro's clips by their text and words by their tokens", () => {
    const line = createTimeline(segment);
    line.addSpoken("Hello there.", [
      ["Hello", 0.1, 0.4],
      ["there", 0.5, 0.9],
    ]);
    line.addSpoken("Second line here.", [
      ["Second", 0.1, 0.5],
      ["line", 0.6, 0.8],
      ["here", 0.9, 1.2],
    ]);
    expect(line.wordAt(0, 0.2)).toBeNull();
    line.decoded(0, 1, sound(0, 1));
    line.decoded(1, 1.5, sound(0, 1.5));
    expect(spokenAt(line, 0, 0.6)).toBe("there.");
    expect(spokenAt(line, 1, 0.7)).toBe("line");
    expect(spokenAt(line, 1, 1.4)).toBe("here.");
  });

  it("spreads a clip's words over its sound when there are no tokens", () => {
    const line = createTimeline(segment);
    line.addRange(0, 12);
    line.decoded(0, 2, sound(0.5, 1.5));
    expect(spokenAt(line, 0, 0)).toBe("Hello");
    expect(spokenAt(line, 0, 1.4)).toBe("there.");
  });

  it("finds a clip's text when the engine's copy differs, starting where the last ended", () => {
    const line = createTimeline(segment);
    line.addSpoken("Hello there.", []);
    line.addSpoken("something else", []);
    line.decoded(0, 1, sound(0, 1));
    line.decoded(1, 1, sound(0, 1));
    expect(spokenAt(line, 1, 0)).toBe("Second");
  });

  it("knows where in the decoded audio a word starts", () => {
    const line = createTimeline(segment);
    line.addSpoken("Hello there.", [
      ["Hello", 0.1, 0.4],
      ["there", 0.5, 0.9],
    ]);
    line.addSpoken("Second line here.", [
      ["Second", 0.1, 0.5],
      ["line", 0.6, 0.8],
    ]);
    expect(line.timeOf(segment.indexOf("there"))).toBeNull();
    line.decoded(0, 1, sound(0, 1));
    expect(line.timeOf(segment.indexOf("there"))).toBe(0.5);
    expect(line.timeOf(segment.indexOf("line"))).toBeNull();
    line.decoded(1, 1.5, sound(0, 1.5));
    expect(line.timeOf(segment.indexOf("line"))).toBe(1.6);
    expect(line.timeOf(segment.length + 5)).toBeNull();
  });

  it("measures the pace of what's been decoded", () => {
    const line = createTimeline(segment);
    line.addRange(0, 12);
    line.addRange(13, segment.length);
    expect(line.pace()).toEqual({ chars: 0, seconds: 0 });
    line.decoded(0, 1.2, sound(0, 1.2));
    expect(line.pace()).toEqual({ chars: 12, seconds: 1.2 });
  });
});
