// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { bringIntoView } from "./bringIntoView";

const box = (top: number, bottom: number) => () => ({ top, bottom, height: bottom - top, left: 0, right: 100, width: 100 }) as DOMRect;

function moves(wordTop: number, padding = ""): boolean {
  const scroller = document.createElement("div");
  scroller.style.scrollPaddingBottom = padding;
  document.body.replaceChildren(scroller);
  scroller.getBoundingClientRect = box(0, 600);
  const scrolled = vi.fn();
  scroller.scrollTo = scrolled;
  scroller.scrollBy = scrolled;
  const word = document.createRange();
  word.getBoundingClientRect = box(wordTop, wordTop + 20);
  bringIntoView(scroller, word, false);
  return scrolled.mock.calls.length > 0;
}

it("leaves a word that's in view where it is", () => {
  expect(moves(300)).toBe(false);
  expect(moves(530)).toBe(false);
});

it("keeps a word out of the room left at the bottom", () => {
  expect(moves(530, "96px")).toBe(true);
  expect(moves(470, "96px")).toBe(false);
});
