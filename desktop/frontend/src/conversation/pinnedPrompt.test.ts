import { describe, expect, it } from "vitest";
import { pinnedPrompt } from "./pinnedPrompt";

// Rows 40 tall from 100, prompts at rows 0, 3 and 7. The bar reaches `under`;
// a row brought to the top lands 12 below it.
const rows = Array.from({ length: 10 }, (_, i) => ({ start: 100 + i * 40, end: 140 + i * 40 }));
const prompts = [0, 3, 7];
const at = (under: number) => pinnedPrompt(prompts, rows, under, under + 12);

describe("pinnedPrompt", () => {
  it("pins nothing before the first prompt has gone behind the bar", () => {
    expect(at(0)).toBeNull();
    expect(at(120)).toBeNull();
  });

  it("pins the prompt of the turn being read once it's wholly behind the bar", () => {
    expect(at(140)).toBe(0);
    expect(at(200)).toBe(0);
    expect(at(260)).toBe(3);
    expect(at(500)).toBe(7);
  });

  it("lets go while the next prompt still shows", () => {
    expect(at(230)).toBeNull();
  });

  it("pins nothing for a prompt brought to the top, so going back to one never pins the one before", () => {
    expect(at(220 - 12)).toBeNull();
  });

  it("pins nothing for a prompt brought to the top that stops a fraction short, as a zoom leaves it", () => {
    expect(at(220 - 12 - 0.7)).toBeNull();
  });

  it("pins the turn's prompt above a row of it brought to the top, which lands below the bar", () => {
    expect(at(300 - 12)).toBe(3);
  });

  it("pins nothing in a chat without prompts", () => {
    expect(pinnedPrompt([], rows, 300, 312)).toBeNull();
  });
});
