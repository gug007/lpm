// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../windowFocus", () => ({ focusDetachedTerminal: () => {} }));
vi.mock("../store/app", async () => {
  const { create } = await import("zustand");
  return {
    useAppStore: create<{ view: string; setView: (view: string) => void }>((set) => ({
      view: "projects",
      setView: (view) => set({ view }),
    })),
  };
});

import { useAppStore } from "../store/app";
import { BoardToggleButton } from "./BoardToggleButton";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useAppStore.setState({ view: "projects" });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<BoardToggleButton />));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

const button = () => host.querySelector("button")!;
const tooltip = () => document.querySelector('[role="tooltip"]');

function hover() {
  act(() => {
    button().parentElement!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
  });
  act(() => {
    vi.advanceTimersByTime(500);
  });
}

describe("the board button", () => {
  it("shows its hotkey in a popover instead of a native tooltip", () => {
    expect(button().hasAttribute("title")).toBe(false);
    hover();
    expect(tooltip()?.textContent).toBe("Board: every agent at work as a card⌘⇧B");
    expect(tooltip()?.querySelector("kbd")?.textContent).toBe("⌘⇧B");
  });

  it("names the way back while the board is up", () => {
    act(() => useAppStore.setState({ view: "board" }));
    hover();
    expect(tooltip()?.textContent).toBe("Close the board⌘⇧B");
  });
});
