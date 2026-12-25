// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useDraftReplaced } from "./useDraftReplaced";

let container: HTMLDivElement;
let root: Root;
let field: HTMLDivElement;
const letGo = vi.fn();

function Harness() {
  const ref = useRef<HTMLDivElement>(null);
  useDraftReplaced(ref, letGo);
  return <div ref={ref}>Fix the cart</div>;
}

function select(start: number, end: number) {
  const range = document.createRange();
  range.setStart(field.firstChild!, start);
  range.setEnd(field.firstChild!, end);
  const sel = window.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
}

const input = (inputType: string) =>
  field.dispatchEvent(new InputEvent("beforeinput", { inputType, data: "x", bubbles: true }));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  letGo.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<Harness />));
  field = container.querySelector("div")!;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("lets go when the whole prompt is typed or pasted over", () => {
  select(0, 12);
  input("insertText");
  field.dispatchEvent(new Event("paste", { bubbles: true }));
  expect(letGo).toHaveBeenCalledTimes(2);
});

it("holds on while the prompt is only edited", () => {
  select(12, 12);
  input("insertText");
  select(0, 7);
  input("insertText");
  select(0, 12);
  input("formatBold");
  expect(letGo).not.toHaveBeenCalled();
});
