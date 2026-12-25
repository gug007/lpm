// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useButtonMenu } from "./useButtonMenu";

function Menu() {
  const { open, setOpen, menuRef, buttonRef } = useButtonMenu();
  return (
    <div ref={menuRef}>
      <button ref={buttonRef} onClick={() => setOpen((v) => !v)}>
        Mode
      </button>
      {open && <button data-item>Terminal</button>}
    </div>
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const item = () => container.querySelector<HTMLElement>("[data-item]");
const escape = () => act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));

it("closes the menu alone on the first Escape, back on its button", () => {
  const closeForm = vi.fn();
  document.addEventListener("keydown", closeForm);
  act(() => root.render(<Menu />));
  const button = container.querySelector("button")!;
  act(() => button.click());
  item()!.focus();

  escape();
  expect(item()).toBeNull();
  expect(document.activeElement).toBe(button);
  expect(closeForm).not.toHaveBeenCalled();

  escape();
  expect(closeForm).toHaveBeenCalledTimes(1);
  document.removeEventListener("keydown", closeForm);
});

it("closes on a click outside", () => {
  act(() => root.render(<Menu />));
  act(() => container.querySelector("button")!.click());
  act(() => void document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
  expect(item()).toBeNull();
});
