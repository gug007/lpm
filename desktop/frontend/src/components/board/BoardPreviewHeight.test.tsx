// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useBoard } from "../../store/board";
import { BoardPreviewHeight } from "./BoardPreviewHeight";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useBoard.setState({ rows: 8 });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<BoardPreviewHeight />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

const field = () => host.querySelector("input")!;
const pressed = () => host.querySelector('[aria-pressed="true"]')?.textContent;
const rows = () => useBoard.getState().rows;

function type(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const leave = () => act(() => field().dispatchEvent(new FocusEvent("focusout", { bubbles: true })));

describe("the preview height", () => {
  it("takes a height of the user's own as it's typed", () => {
    expect(pressed()).toBe("8");
    type("1");
    expect(field().value).toBe("1");
    expect(rows()).toBe(8);
    type("12");
    expect(rows()).toBe(12);
    expect(pressed()).toBeUndefined();
  });

  it.each([
    ["1", 3, "3"],
    ["99", 40, "40"],
    ["", 8, "8"],
  ])("settles %j on a height it can draw when the field is left", (text, height, shown) => {
    type(text);
    leave();
    expect(rows()).toBe(height);
    expect(field().value).toBe(shown);
  });

  it("shows a preset in the field once it's clicked", () => {
    type("1");
    act(() => host.querySelectorAll("button")[2].click());
    expect(rows()).toBe(15);
    expect(field().value).toBe("15");
  });
});
