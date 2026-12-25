// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { linesLeft } from "./askLines";

const LINE = 20;

// The line each character is on, as the browser would lay the text out.
const lineAt = (text: string, at: number) => text.slice(0, at).split("\n").length - 1;

function layOut() {
  vi.spyOn(Range.prototype, "getBoundingClientRect").mockImplementation(function (this: Range) {
    const text = (this.startContainer as Text).data;
    return { bottom: (lineAt(text, this.startOffset) + 1) * LINE } as DOMRect;
  });
}

function boxOf(html: string): HTMLElement {
  const box = document.createElement("div");
  box.innerHTML = html;
  return box;
}

afterEach(() => vi.restoreAllMocks());

const command = (n: number) => Array.from({ length: n }, (_, i) => `step ${i}`).join("\n");

it("counts the lines of a command that end below the foot of the box", () => {
  layOut();
  const box = boxOf(`<pre>${command(36)}\n</pre>`);
  expect(linesLeft(box, 10 * LINE)).toEqual({ below: 26, total: 36 });
  expect(linesLeft(box, 10 * LINE + 5)).toEqual({ below: 26, total: 36 });
  expect(linesLeft(box, 36 * LINE)).toEqual({ below: 0, total: 36 });
});

it("counts empty lines too", () => {
  layOut();
  const box = boxOf("<pre></pre>");
  box.firstElementChild!.textContent = "a\n\nb\nc";
  expect(linesLeft(box, 2 * LINE)).toEqual({ below: 2, total: 4 });
});

it("counts a diff's rows and the lines folded behind a button", () => {
  const box = boxOf(`<div data-code-rows="">${"<div></div>".repeat(5)}</div><div data-folded-lines="12"></div>`);
  [...box.querySelectorAll("[data-code-rows] > div")].forEach((row, i) => {
    row.getBoundingClientRect = () => ({ bottom: (i + 1) * LINE }) as DOMRect;
  });
  expect(linesLeft(box, 2 * LINE)).toEqual({ below: 15, total: 17 });
});
