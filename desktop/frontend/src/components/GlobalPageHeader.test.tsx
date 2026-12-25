// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../hooks/useIsFullscreen", () => ({ useIsFullscreen: () => false }));

import { installWindowDrag } from "../windowDrag";
import { GlobalPageHeader } from "./GlobalPageHeader";
import { LessonsView } from "./lessons/LessonsView";

const DRAG_RULE = /^\.app-drag \{[^}]*\}/m.exec(readFileSync("src/styles/globals.css", "utf8"))![0];

const win = { startDragging: vi.fn(() => Promise.resolve()), toggleMaximize: vi.fn(() => Promise.resolve()) };
let host: HTMLDivElement;
let root: Root;
let style: HTMLStyleElement;
let uninstall: () => void;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  inheritCustomProperties();
  style = document.createElement("style");
  style.textContent = DRAG_RULE;
  document.head.appendChild(style);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  uninstall = installWindowDrag(win);
});

afterEach(() => {
  uninstall();
  act(() => root.unmount());
  host.remove();
  style.remove();
  vi.restoreAllMocks();
});

const show = (page: ReactNode) => act(() => root.render(page));

// happy-dom reads a custom property only where it is set. Browsers hand it down.
function inheritCustomProperties() {
  const own = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => ({
    ...own(el),
    getPropertyValue(name: string) {
      for (let at: Element | null = el; at; at = at.parentElement) {
        const value = own(at).getPropertyValue(name);
        if (value) return value;
      }
      return "";
    },
  }) as CSSStyleDeclaration);
}

/** Whether the press went to the window, taking it from what was pressed. */
function drags(target: Element): boolean {
  win.startDragging.mockClear();
  const event = new MouseEvent("mousedown", { button: 0, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(win.startDragging.mock.calls.length === 1);
  return event.defaultPrevented;
}

function zooms(target: Element): boolean {
  win.toggleMaximize.mockClear();
  target.dispatchEvent(new MouseEvent("dblclick", { button: 0, bubbles: true, cancelable: true }));
  return win.toggleMaximize.mock.calls.length === 1;
}

describe("the header of an app-wide page", () => {
  it.each([{ wide: false }, { wide: true }])("leaves its controls out of the window drag (wide: $wide)", ({ wide }) => {
    show(
      <GlobalPageHeader
        wide={wide}
        title="Ports"
        description="Everything listening"
        badge={<button data-at="badge">Clear</button>}
        actions={
          <>
            <label data-at="label">
              <input data-at="input" />
            </label>
            <button data-at="button">Refresh</button>
          </>
        }
      />,
    );
    for (const at of ["input", "label", "button", "badge"]) {
      const control = host.querySelector(`[data-at="${at}"]`)!;
      expect(drags(control), at).toBe(false);
      expect(zooms(control), at).toBe(false);
    }
    for (const at of ["h1", "p", "header", "header > div", ".app-drag"]) {
      const empty = host.querySelector(at)!;
      expect(drags(empty), at).toBe(true);
      expect(zooms(empty), at).toBe(true);
    }
  });

  it("lets a click into the Lessons search box", () => {
    show(<LessonsView />);
    expect(drags(host.querySelector('input[aria-label="Search lessons"]')!)).toBe(false);
    expect(drags(host.querySelector("h1")!)).toBe(true);
  });
});
