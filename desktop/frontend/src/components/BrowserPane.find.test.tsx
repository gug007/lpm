// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FindResults } from "./terminal/terminalFind";

const h = vi.hoisted(() => ({
  heard: new Map<string, Set<(p: unknown) => void>>(),
  asked: [] as unknown[][],
  answer: { index: 0, count: 2, capped: false } as unknown,
}));

vi.mock("../../bridge/commands", () => {
  const nothing = () => Promise.resolve();
  const names = [
    "OpenBrowser", "SetBrowserBounds", "SetBrowserTheme", "SetBrowserZoom", "NavigateBrowser", "BrowserBack",
    "BrowserForward", "BrowserReload", "ClearSiteData", "InspectBrowser", "LocalServerDown", "HideBrowser", "CloseBrowser", "KeepBrowsers",
    "PageErrors", "ClearPageErrors", "CutPages", "StopBrowser",
  ];
  return {
    ...Object.fromEntries(names.map((n) => [n, nothing])),
    FindInBrowser: async (...args: unknown[]) => {
      h.asked.push(args);
      return h.answer as FindResults;
    },
  };
});
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: (p: unknown) => void) => {
    const fns = h.heard.get(name) ?? new Set();
    h.heard.set(name, fns.add(fn));
    return () => fns.delete(fn);
  },
}));
vi.mock("../platform", async (original) => ({
  ...(await original<typeof import("../platform")>()),
  isLinux: false,
  isWindows: false,
}));
vi.mock("./browser/PickButton", () => ({ PickButton: () => null }));
vi.mock("./browser/usePickInBrowser", () => ({ usePickInBrowser: () => ({ picking: false }) }));
vi.mock("../peer/projectPorts", () => ({
  projectAddress: async (_p: string, url: string) => url,
  ownPageUrl: (_p: string, url: string) => url,
}));
vi.mock("../store/settings", () => ({ getSettings: () => ({ browserTheme: "light" }), saveSettings: vi.fn() }));
vi.mock("../theme", () => ({ isDarkTheme: () => false }));

import { setBrowserStartUrl } from "../browserStartUrls";
import { usePageHoles } from "../pageHoles/pageHoles";
import { useOverlayStore } from "../store/overlay";
import { BrowserPane } from "./BrowserPane";

let container: HTMLDivElement;
let root: Root;

const tick = () => act(async () => void (await new Promise<void>((r) => setTimeout(r, 20))));
const emit = (name: string, payload: object) =>
  act(async () => h.heard.get(name)?.forEach((fn) => fn({ id: "browser-1", ...payload })));
const field = () => container.querySelector<HTMLInputElement>('[aria-label="Find on the page"]');
const type = async (text: string) => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field()!, text);
    field()!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await tick();
};
const key = async (name: string, shiftKey = false) => {
  act(() => void field()!.dispatchEvent(new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true, cancelable: true })));
  await tick();
};
const asked = () => h.asked.splice(0).map(([, query, step]) => [query, step]);

beforeEach(async () => {
  usePageHoles.setState({ cuts: true });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  h.asked = [];
  h.answer = { index: 0, count: 2, capped: false };
  setBrowserStartUrl("browser-1", "http://localhost:3000/cart");
  await act(async () => root.render(<BrowserPane id="browser-1" projectName="shop" projectLabel="Shop" active />));
  await tick();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Find in a browser tab", () => {
  it("counts the matches on the page and steps through them", async () => {
    await emit("browser-key", { act: "find" });
    expect(document.activeElement).toBe(field());
    await type("total");
    expect(container.textContent).toContain("1 of 2");
    h.answer = { index: 1, count: 2, capped: false };
    await key("Enter");
    expect(container.textContent).toContain("2 of 2");
    await key("Enter", true);
    expect(asked()).toEqual([["total", 0], ["total", 1], ["total", -1]]);
  });

  it("closes on Esc and takes the marks off the page", async () => {
    await emit("browser-key", { act: "find" });
    await type("total");
    asked();
    await key("Escape");
    expect(field()).toBeNull();
    expect(asked()).toEqual([["", 0]]);
  });

  it("marks the page again once it loaded anew, and says when nothing matches", async () => {
    await emit("browser-key", { act: "find" });
    await type("total");
    asked();
    h.answer = { index: -1, count: 0, capped: false };
    await emit("browser-loading", { phase: "started" });
    expect(asked()).toEqual([]);
    await emit("browser-loading", { phase: "done" });
    await tick();
    expect(asked()).toEqual([["total", 0]]);
    expect(container.textContent).toContain("No matches");
  });

  it("floats over the page with a hole of its own, or sits above it where none can be cut", async () => {
    await emit("browser-key", { act: "find" });
    const bar = () => container.querySelector('[role="search"]')!;
    expect(bar().className).toContain("absolute");
    expect(useOverlayStore.getState().inline.map((box) => box.current)).toContain(bar());
    expect(useOverlayStore.getState().count).toBe(0);
    act(() => usePageHoles.setState({ cuts: false }));
    expect(bar().className).not.toContain("absolute");
  });
});
