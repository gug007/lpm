// @vitest-environment happy-dom
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AddressField } from "./AddressField";

const PAGE = "http://localhost:3000/products";
const h = { left: vi.fn(), gone: vi.fn() };
let host: HTMLDivElement;
let root: Root;

function Field() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(PAGE);
  return (
    <AddressField
      inputRef={inputRef}
      value={value}
      own={PAGE}
      onType={setValue}
      onRestore={() => setValue(PAGE)}
      onLeave={h.left}
      onGo={h.gone}
    />
  );
}

const input = () => host.querySelector("input")!;
const selected = () => input().value.slice(input().selectionStart ?? 0, input().selectionEnd ?? 0);
const fire = (event: Event) => act(() => void input().dispatchEvent(event));
const mouse = (type: string) => new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 });

// What a browser does around the events: the press focuses the field and puts
// the cursor there, a drag selects from it.
function click({ at, to = at }: { at: number; to?: number }) {
  fire(mouse("mousedown"));
  act(() => {
    input().focus();
    input().setSelectionRange(Math.min(at, to), Math.max(at, to));
  });
  const up = mouse("mouseup");
  fire(up);
  return up;
}

function type(text: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  h.left.mockClear();
  act(() => root.render(<Field />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the address field", () => {
  it("selects the whole address on the click that gets to it, and places the cursor on the next", () => {
    expect(click({ at: 10 }).defaultPrevented).toBe(true);
    expect(selected()).toBe(PAGE);
    expect(click({ at: 10 }).defaultPrevented).toBe(false);
    expect([input().selectionStart, input().selectionEnd]).toEqual([10, 10]);
  });

  it("keeps the part that was dragged over on the way in", () => {
    click({ at: 7, to: 16 });
    expect(selected()).toBe("localhost");
  });

  it("selects it all when a key or the app gets to it", () => {
    act(() => input().focus());
    expect(selected()).toBe(PAGE);
  });

  it("comes back as it was when only the window was away", () => {
    act(() => input().focus());
    act(() => input().setSelectionRange(4, 4));
    // The field stays the active element while another app has the keyboard.
    fire(new FocusEvent("focusout", { bubbles: true }));
    expect(h.left).not.toHaveBeenCalled();
    fire(new FocusEvent("focusin", { bubbles: true }));
    expect([input().selectionStart, input().selectionEnd]).toEqual([4, 4]);
  });

  it("puts the page's address back on Esc, selected, and leaves the next Esc alone", () => {
    act(() => input().focus());
    type("localhost:3001/docs");
    const esc = () => new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    const first = esc();
    fire(first);
    expect(input().value).toBe(PAGE);
    expect(selected()).toBe(PAGE);
    expect(first.defaultPrevented).toBe(true);
    const second = esc();
    fire(second);
    expect(second.defaultPrevented).toBe(false);
  });
});
