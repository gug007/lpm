import { describe, expect, it } from "vitest";
import { selectionSpot } from "./selectionSpot";

const view = { top: 100, bottom: 500, left: 200, right: 800 };
const bar = { width: 200, height: 30 };
const line = (top: number, left = 300, right = 500) => ({ top, bottom: top + 20, left, right });

describe("selectionSpot", () => {
  it("sits over the first line, centered on it", () => {
    expect(selectionSpot([line(250), line(270, 200, 700)], view, bar)).toEqual({ left: 100, top: 114 });
  });

  it("goes under the last line where there's no room over the first", () => {
    expect(selectionSpot([line(110), line(130)], view, bar)).toEqual({ left: 100, top: 56 });
  });

  it("stays at the top of words that fill the view", () => {
    expect(selectionSpot([line(40), line(490)], view, bar)).toEqual({ left: 100, top: 8 });
  });

  it("keeps inside the view's sides", () => {
    expect(selectionSpot([line(250, 200, 220)], view, bar)?.left).toBe(8);
    expect(selectionSpot([line(250, 780, 800)], view, bar)?.left).toBe(392);
  });

  it("is nowhere once the words are scrolled away", () => {
    expect(selectionSpot([line(40)], view, bar)).toBeNull();
    expect(selectionSpot([line(520)], view, bar)).toBeNull();
    expect(selectionSpot([], view, bar)).toBeNull();
  });
});
