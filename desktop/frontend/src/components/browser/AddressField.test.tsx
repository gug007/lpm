// @vitest-environment happy-dom
import { act, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../peer/projectPorts", () => ({ ownPageUrl: (_p: string, url: string) => url }));

import { nameVisit, recordVisit, visitedPages } from "../../visitedPages";
import { AddressField } from "./AddressField";

const PAGE = "http://localhost:3000/products";
const SERVICES = [{ name: "web", port: 3000 }];
const h = { left: vi.fn(), gone: vi.fn(), opened: vi.fn() };
let host: HTMLDivElement;
let root: Root;

function Field() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(PAGE);
  return (
    <AddressField
      projectName="shop"
      services={SERVICES}
      inputRef={inputRef}
      value={value}
      own={PAGE}
      onType={setValue}
      onRestore={() => setValue(PAGE)}
      onLeave={h.left}
      onGo={h.gone}
      onOpen={h.opened}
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
  localStorage.clear();
  Object.values(h).forEach((fn) => fn.mockClear());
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
    fire(esc());
    expect(input().value).toBe("localhost:3001/docs");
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

describe("the list under the address", () => {
  const rows = () => [...document.querySelectorAll('[role="option"]')];
  const chosen = () => rows().findIndex((row) => row.getAttribute("aria-selected") === "true");
  const key = (name: string, more: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more });
    fire(event);
    return event;
  };

  beforeEach(() => {
    for (const path of ["cart", "cart", "cart/shipping"]) recordVisit("shop", `http://localhost:3000/${path}`);
    nameVisit("shop", "http://localhost:3000/cart", "Your cart");
    act(() => input().focus());
  });

  it("opens the first match on Return for words, and takes the arrows round", () => {
    expect(rows()).toHaveLength(0);
    type("cart");
    expect(rows().map((row) => row.querySelector("span + span")!.textContent)).toEqual([
      "localhost:3000/cart",
      "localhost:3000/cart/shipping",
      "Search Google for “cart”",
    ]);
    expect(chosen()).toBe(0);
    key("ArrowUp");
    expect(chosen()).toBe(2);
    key("ArrowDown");
    key("ArrowDown");
    expect(input().getAttribute("aria-activedescendant")).toBe(rows()[1].id);
    key("Enter");
    expect(h.opened).toHaveBeenCalledWith("http://localhost:3000/cart/shipping");
    expect(rows()).toHaveLength(0);
  });

  it("leaves an address that's typed out to open as it is", () => {
    type("localhost:3000/cart/s");
    expect(chosen()).toBe(-1);
    expect(key("Enter").defaultPrevented).toBe(false);
    expect(h.opened).not.toHaveBeenCalled();
    act(() => void host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    expect(h.gone).toHaveBeenCalled();
    expect(rows()).toHaveLength(0);
  });

  it("lets a page go from the list, and stays open", () => {
    type("cart");
    act(() => document.querySelector<HTMLButtonElement>('[aria-label="Remove localhost:3000/cart from the list"]')!.click());
    expect(visitedPages("shop").map((p) => p.url)).toEqual(["http://localhost:3000/cart/shipping"]);
    expect(rows()).toHaveLength(2);
    expect(h.opened).not.toHaveBeenCalled();
  });

  it("closes on Esc and once the field is left, and keeps what was typed", () => {
    type("cart");
    key("Escape");
    expect(rows()).toHaveLength(0);
    expect(input().value).toBe("cart");
    type("cart ");
    expect(rows()).not.toHaveLength(0);
    act(() => input().blur());
    expect(rows()).toHaveLength(0);
  });
});
