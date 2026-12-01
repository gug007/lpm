// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RecentFolder } from "../recentFolders";

const mocks = vi.hoisted(() => ({
  add: vi.fn(async (paths: string[], onStep: (path: string, step: "busy" | "done") => void) => {
    for (const p of paths) onStep(p, "done");
  }),
}));

vi.mock("../store/addRecentFolders", () => ({ addRecentFolders: mocks.add }));

import { FirstRunSuggestions } from "./FirstRunSuggestions";

const folder = (name: string, label = "Cursor"): RecentFolder => ({
  path: `/Users/me/code/${name}`,
  name,
  stack: "Node",
  uses: [{ app: label.toLowerCase(), label, usedAt: null }],
  protectedPlace: null,
});

const FOLDERS = ["shop", "api", "docs", "firmware", "ios", "ml", "infra"].map((n, i) =>
  folder(n, i % 2 ? "Claude Code" : "Cursor"),
);

let container: HTMLDivElement;
let root: Root;

const rows = () => [...container.querySelectorAll<HTMLElement>("[role=checkbox]")];
const button = (text: string) => {
  const el = [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text));
  if (!el) throw new Error(`no "${text}" button`);
  return el;
};
const click = (el: HTMLElement) => act(() => el.click());
const key = (el: HTMLElement, k: string) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  });

async function show(folders = FOLDERS, scanning = false) {
  await act(async () => root.render(<FirstRunSuggestions folders={folders} scanning={scanning} />));
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.add.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("FirstRunSuggestions", () => {
  it("shows five folders unchecked, names the apps, and keeps Add off", async () => {
    await show();
    expect(rows()).toHaveLength(5);
    expect(rows().every((r) => r.getAttribute("aria-checked") === "false")).toBe(true);
    expect(container.textContent).toContain("Folders you used recently in Cursor and Claude Code");
    expect(button("Add projects").disabled).toBe(true);
  });

  it("adds the checked folders in list order", async () => {
    await show();
    await click(rows()[2]);
    await click(rows()[0]);
    expect(button("Add 2 projects").disabled).toBe(false);
    await act(async () => button("Add 2 projects").click());
    expect(mocks.add).toHaveBeenCalledWith(["/Users/me/code/shop", "/Users/me/code/docs"], expect.any(Function));
    expect(container.textContent).toContain("Added");
  });

  it("toggles with Space, moves with arrows and adds with Enter", async () => {
    await show();
    await key(rows()[0], " ");
    await key(rows()[0], "ArrowDown");
    expect(document.activeElement).toBe(rows()[1]);
    await key(rows()[1], " ");
    await key(rows()[1], "Enter");
    expect(mocks.add).toHaveBeenCalledWith(["/Users/me/code/shop", "/Users/me/code/api"], expect.any(Function));
  });

  it("shows the rest in place and drops their checks when folded again", async () => {
    await show();
    await click(button("Show 2 more"));
    expect(rows()).toHaveLength(7);
    await click(rows()[6]);
    await click(rows()[0]);
    await click(button("Show fewer"));
    expect(button("Add 1 project").disabled).toBe(false);
  });

  it("selects every shown folder, then clears them", async () => {
    await show();
    await click(button("Select all"));
    expect(button("Add 5 projects").disabled).toBe(false);
    await click(button("Clear"));
    expect(button("Add projects").disabled).toBe(true);
  });

  it("shows placeholders while the list is still being read", async () => {
    await show([], true);
    expect(container.textContent).toContain("Looking for your recent projects");
    expect(rows()).toHaveLength(0);
  });
});
