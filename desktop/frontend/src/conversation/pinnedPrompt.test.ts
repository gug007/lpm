import { describe, expect, it } from "vitest";
import { promptLine, type PromptLineView } from "./pinnedPrompt";

// Rows 40 tall from 100, prompts at rows 0, 3 and 7. The line is 30 tall, so a
// row brought to the top lands 42 under it: row 3, at 220, scrolled to 178.
const rows = Array.from({ length: 10 }, (_, i) => ({ start: 100 + i * 40, end: 140 + i * 40 }));
const prompts = [0, 3, 7];
const at = (top: number, over: Partial<PromptLineView> = {}) =>
  promptLine(prompts, rows, { top, max: 1000, bar: 30, always: false, ...over });

describe("promptLine", () => {
  it("shows nothing until the first prompt has gone behind the line", () => {
    expect(at(0).at).toBeNull();
    expect(at(109).at).toBeNull();
    expect(at(110).at).toBe(0);
  });

  it("shows the prompt of the turn being read", () => {
    expect(at(170).at).toBe(0);
    expect(at(230).at).toBe(3);
    expect(at(500).at).toBe(7);
  });

  it("stays on a prompt brought to the top, a fraction short of it too, as a zoom leaves it", () => {
    expect(at(178).at).toBe(3);
    expect(at(178 - 0.7).at).toBe(3);
  });

  it("is there from the chat's start with pins to hold", () => {
    expect(at(0, { always: true }).at).toBe(0);
    expect(at(60, { always: true }).at).toBe(0);
  });

  it("steps back to the turn's own prompt first, then to the one before", () => {
    expect(at(230).before).toBe(3);
    expect(at(178).before).toBe(0);
    expect(at(178 - 0.7).before).toBe(0);
    expect(at(58).before).toBeNull();
    expect(at(0).before).toBeNull();
  });

  it("steps on to the next prompt, until the last one or the end", () => {
    expect(at(58).after).toBe(3);
    expect(at(178).after).toBe(7);
    expect(at(230).after).toBe(7);
    expect(at(500).after).toBeNull();
    expect(at(230, { max: 230 }).after).toBeNull();
  });

  it("steps past a first prompt that shows at the chat's start, and to one further down", () => {
    expect(at(0).after).toBe(3);
    expect(at(0, { always: true }).after).toBe(3);
    expect(promptLine([3, 7], rows, { top: 0, max: 1000, bar: 30, always: true }).after).toBe(3);
  });

  it("shows nothing in a chat without prompts", () => {
    const none = { at: null, before: null, after: null };
    expect(promptLine([], rows, { top: 300, max: 1000, bar: 30, always: true })).toEqual(none);
  });
});
