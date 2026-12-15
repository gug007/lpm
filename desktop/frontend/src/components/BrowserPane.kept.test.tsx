// @vitest-environment happy-dom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  calls: [] as unknown[][],
  listeners: new Set<(p: { id: string; url: string }) => void>(),
  kept: {} as Record<string, string>,
}));

vi.mock("../../bridge/commands", () => {
  const record = (name: string) => (...args: unknown[]) => {
    h.calls.push([name, ...args]);
    return Promise.resolve();
  };
  const names = [
    "OpenBrowser", "SetBrowserBounds", "SetBrowserTheme", "NavigateBrowser", "BrowserBack", "BrowserForward",
    "BrowserReload", "InspectBrowser", "HideBrowser", "CloseBrowser", "PickInBrowser", "CancelBrowserPick",
  ];
  return {
    ...Object.fromEntries(names.map((n) => [n, record(n)])),
    KeepBrowsers: async (ids: string[]) => {
      h.calls.push(["KeepBrowsers", ids]);
      return h.kept;
    },
  };
});
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (_name: string, fn: (p: { id: string; url: string }) => void) => {
    h.listeners.add(fn);
    return () => h.listeners.delete(fn);
  },
}));
vi.mock("../platform", async (original) => ({
  ...(await original<typeof import("../platform")>()),
  isLinux: false,
  isWindows: false,
}));
vi.mock("./browser/PickButton", () => ({ PickButton: () => null }));
vi.mock("../peer/projectPorts", () => ({ projectAddress: async (_p: string, url: string) => url }));
vi.mock("../store/settings", () => ({ getSettings: () => ({ browserTheme: "light" }), saveSettings: vi.fn() }));
vi.mock("../theme", () => ({ isDarkTheme: () => false }));

import { closeProjectPages, findKeptPages, keptPageUrl } from "../keptPages";
import { rememberPageTabs } from "../pageTabs";
import { makeBrowser, makePaneLeaf } from "../paneTree";
import { useBrowserUrls } from "../store/browserUrls";
import { BrowserPane } from "./BrowserPane";

let container: HTMLDivElement;
let root: Root;

const called = (name: string) => h.calls.filter(([n]) => n === name).map(([, ...args]) => args);
const navigated = (id: string, url: string) => h.listeners.forEach((fn) => fn({ id, url }));
const tick = () => act(() => new Promise<void>((r) => setTimeout(r, 30)));

async function mount(id: string, active = true) {
  await act(async () => {
    root.render(
      <StrictMode>
        <BrowserPane id={id} projectName="shop" projectLabel="Shop" active={active} />
      </StrictMode>,
    );
  });
  await tick();
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  h.calls.length = 0;
  h.kept = {};
  sessionStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a browser tab whose page outlived a reload", () => {
  it("asks for the pages of the tabs that come back, so the rest close", async () => {
    rememberPageTabs("shop", makePaneLeaf("pane-1", [makeBrowser("browser-1")]));
    await findKeptPages();
    expect(called("KeepBrowsers")).toEqual([[["browser-1"]]]);
  });

  it("takes its page back where it is, without opening or closing it", async () => {
    h.kept = { "browser-1": "http://localhost:5191/cart" };
    await findKeptPages();
    await mount("browser-1");

    expect(container.querySelector("input")?.value).toBe("http://localhost:5191/cart");
    expect(container.textContent).not.toContain("Search the web");
    expect(useBrowserUrls.getState().urls["browser-1"]).toBe("http://localhost:5191/cart");
    expect(called("SetBrowserBounds").map(([id]) => id)).toContain("browser-1");
    expect(called("SetBrowserTheme")).toContainEqual(["browser-1", false]);
    expect(called("OpenBrowser")).toEqual([]);
    expect(called("NavigateBrowser")).toEqual([]);
    expect(called("CloseBrowser")).toEqual([]);

    act(() => root.render(null));
    expect(called("CloseBrowser")).toEqual([["browser-1"]]);
    expect(useBrowserUrls.getState().urls["browser-1"]).toBeUndefined();
  });

  it("leaves the page out of sight while its tab isn't the one shown", async () => {
    h.kept = { "browser-1": "http://localhost:5191/" };
    await findKeptPages();
    await mount("browser-1", false);
    expect(called("HideBrowser").length).toBeGreaterThan(0);
    expect(called("SetBrowserBounds")).toEqual([]);
  });

  it("shows where the page went while its project was closed", async () => {
    h.kept = { "browser-1": "http://localhost:5191/cart" };
    await findKeptPages();
    navigated("browser-1", "http://localhost:5191/signin");
    navigated("browser-9", "http://localhost:1/");
    expect(keptPageUrl("browser-9")).toBeUndefined();
    await mount("browser-1");
    expect(container.querySelector("input")?.value).toBe("http://localhost:5191/signin");
  });

  it("hands the page back once, and stops listening when none wait", async () => {
    const before = h.listeners.size;
    h.kept = { "browser-1": "http://localhost:5191/" };
    await findKeptPages();
    expect(h.listeners.size).toBe(before + 1);
    await mount("browser-1");
    expect(keptPageUrl("browser-1")).toBeUndefined();
    act(() => root.render(null));
    expect(h.listeners.size).toBe(before);
    await mount("browser-1");
    expect(container.textContent).toContain("Search the web");
  });

  it("starts a tab that had no page on its start screen", async () => {
    await findKeptPages();
    await mount("browser-2");
    expect(container.textContent).toContain("Search the web");
    expect(called("SetBrowserBounds")).toEqual([]);
  });

  it("closes the pages of a project that was removed before it was opened", async () => {
    rememberPageTabs("shop", makePaneLeaf("pane-1", [makeBrowser("browser-1")]));
    h.kept = { "browser-1": "http://localhost:5191/" };
    await findKeptPages();
    closeProjectPages("shop");
    expect(called("CloseBrowser")).toEqual([["browser-1"]]);
    expect(keptPageUrl("browser-1")).toBeUndefined();
    expect(sessionStorage.length).toBe(0);
  });
});
