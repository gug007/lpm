// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { findMarks } from "./useFindMarks";

const at = (top: number) => ({ getBoundingClientRect: () => ({ top }) }) as Range;

function scroller() {
  const el = document.createElement("div");
  Object.defineProperties(el, { clientHeight: { value: 400 }, scrollHeight: { value: 4000 } });
  el.scrollTop = 1000;
  el.getBoundingClientRect = () => ({ top: 50 }) as DOMRect;
  return el;
}

describe("findMarks", () => {
  it("places each match as far down the scrollbar as it is down the chat", () => {
    expect(findMarks(scroller(), [at(-950), at(50), at(3050)], 1)).toEqual({ all: [0, 100, 400], current: 100 });
  });

  it("draws one mark for matches that would run together, and the current one regardless", () => {
    expect(findMarks(scroller(), [at(50), at(60), at(75), at(90)], 1)).toEqual({ all: [100, 103], current: 101 });
  });

  it("marks none as current before there is one", () => {
    expect(findMarks(scroller(), [], -1)).toEqual({ all: [], current: null });
  });
});
