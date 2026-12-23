// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SuggestedFolder } from "../recentFolders";
import { AI_CLI_OPTIONS, type AICLI } from "../types";

const mocks = vi.hoisted(() => ({
  add: vi.fn(async (paths: string[], onStep: (path: string, step: "busy" | "done") => void) => {
    for (const p of paths) onStep(p, "done");
  }),
  start: vi.fn(async (path: string, _agent: string, onStep: (path: string, step: "busy" | "done") => void) => {
    onStep(path, "done");
  }),
}));

vi.mock("../store/addRecentFolders", () => ({ addRecentFolders: mocks.add, startInRecentFolder: mocks.start }));

import { FirstRunSuggestions } from "./FirstRunSuggestions";

const folder = (name: string, label = "Cursor", agent?: AICLI): SuggestedFolder => ({
  path: `/Users/me/code/${name}`,
  name,
  stack: "Node",
  uses: [{ app: label.toLowerCase(), label, usedAt: null }],
  protectedPlace: null,
  agent: AI_CLI_OPTIONS.find((o) => o.value === agent) ?? null,
});

const FOLDERS = ["shop", "api", "docs", "firmware", "ios", "ml", "infra"].map((n, i) =>
  folder(n, i % 2 ? "Claude Code" : "Cursor"),
);

const SHOP = folder("shop", "Claude Code", "claude");
const API = folder("api", "Codex", "codex");

let container: HTMLDivElement;
let root: Root;

const rows = () => [...container.querySelectorAll<HTMLElement>("[role=checkbox]")];
const findButton = (text: string) =>
  [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith(text));
const button = (text: string) => {
  const el = findButton(text);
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
  mocks.start.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("FirstRunSuggestions", () => {
  it("shows five folders with the latest one checked, and names the apps", async () => {
    await show();
    expect(rows().map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false", "false", "false", "false"]);
    expect(container.textContent).toContain("Folders you used recently in Cursor and Claude Code");
    expect(button("Add 1 project").disabled).toBe(false);
  });

  it("checks the latest folder once a slow read finishes", async () => {
    await show([], true);
    await show();
    expect(rows()[0].getAttribute("aria-checked")).toBe("true");
  });

  it("keeps Add off once nothing is checked", async () => {
    await show();
    await click(rows()[0]);
    expect(rows()[0].getAttribute("aria-checked")).toBe("false");
    expect(button("Add projects").disabled).toBe(true);
  });

  it("adds the checked folders in list order", async () => {
    await show();
    await click(rows()[0]);
    await click(rows()[2]);
    await click(rows()[0]);
    expect(button("Add 2 projects").disabled).toBe(false);
    await act(async () => button("Add 2 projects").click());
    expect(mocks.add).toHaveBeenCalledWith(["/Users/me/code/shop", "/Users/me/code/docs"], expect.any(Function));
    expect(container.textContent).toContain("Added");
  });

  it("toggles with Space, moves with arrows and adds with Enter", async () => {
    await show();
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
    expect(button("Add 2 projects").disabled).toBe(false);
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

  it("starts the latest folder's agent in one click", async () => {
    await show([SHOP, API]);
    await act(async () => button("Start Claude Code here").click());
    expect(mocks.start).toHaveBeenCalledWith("/Users/me/code/shop", "claude", expect.any(Function));
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it("offers the agent of the folder that is checked", async () => {
    await show([SHOP, API, folder("docs")]);
    await click(rows()[0]);
    expect(findButton("Start")).toBeUndefined();
    await click(rows()[1]);
    expect(findButton("Start Codex here")).toBeDefined();
    await click(rows()[1]);
    await click(rows()[2]);
    expect(findButton("Start")).toBeUndefined();
    expect(button("Add 1 project").disabled).toBe(false);
  });

  it("leaves only Add when several folders are checked", async () => {
    await show([SHOP, API]);
    await click(rows()[1]);
    expect(findButton("Start")).toBeUndefined();
    expect(button("Add 2 projects").disabled).toBe(false);
  });

  it("still adds without starting anything", async () => {
    await show([SHOP]);
    await act(async () => button("Add 1 project").click());
    expect(mocks.add).toHaveBeenCalledWith(["/Users/me/code/shop"], expect.any(Function));
    expect(mocks.start).not.toHaveBeenCalled();
  });

  it("starts the agent with Enter when it is offered", async () => {
    await show([SHOP]);
    await key(rows()[0], "Enter");
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it("shows placeholders while the list is still being read", async () => {
    await show([], true);
    expect(container.textContent).toContain("Looking for your recent projects");
    expect(rows()).toHaveLength(0);
  });
});
