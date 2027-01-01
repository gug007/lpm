// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  calls: [] as unknown[][],
  listeners: new Set<(p: { id: string; url: string }) => void>(),
  down: false,
  asked: [] as unknown[][],
  errors: [] as string[],
}));

vi.mock("../../bridge/commands", () => {
  const record = (name: string) => (...args: unknown[]) => {
    h.calls.push([name, ...args]);
    return Promise.resolve();
  };
  const names = [
    "OpenBrowser", "SetBrowserBounds", "SetBrowserTheme", "SetBrowserZoom", "FindInBrowser", "NavigateBrowser", "BrowserBack", "BrowserForward",
    "BrowserReload", "ClearSiteData", "InspectBrowser", "HideBrowser", "CloseBrowser", "KeepBrowsers", "PageErrors", "ClearPageErrors", "CutPages",
  ];
  return {
    ...Object.fromEntries(names.map((n) => [n, record(n)])),
    LocalServerDown: async (...args: unknown[]) => {
      h.asked.push(args);
      return h.down;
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
vi.mock("./browser/usePickInBrowser", () => ({ usePickInBrowser: () => ({ picking: false }) }));
vi.mock("../peer/projectPorts", () => ({
  projectAddress: async (_p: string, url: string) => url,
  projectPortBehind: (_p: string, port: number) => port,
  ownPageUrl: (_p: string, url: string) => url,
}));
vi.mock("../store/settings", () => ({ getSettings: () => ({ browserTheme: "light" }), saveSettings: vi.fn() }));
vi.mock("../theme", () => ({ isDarkTheme: () => false }));
vi.mock("../notifications/toast", () => ({ toast: { error: (message: string) => h.errors.push(message) } }));

import { useBrowserUrls } from "../store/browserUrls";
import { BrowserPane } from "./BrowserPane";

let container: HTMLDivElement;
let root: Root;

const input = () => container.querySelector("input")!;
const called = (name: string) => h.calls.filter(([n]) => n === name).map(([, ...args]) => args);
const navigated = (url: string) => act(() => h.listeners.forEach((fn) => fn({ id: "browser-1", url })));

function type(text: string) {
  act(() => {
    input().focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), text);
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function go(text: string) {
  type(text);
  await act(async () => {
    container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

beforeEach(async () => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  Object.assign(h, { calls: [], down: false, asked: [], errors: [] });
  await act(async () => {
    root.render(<BrowserPane id="browser-1" projectName="shop" projectLabel="Shop" active />);
  });
});

afterEach(async () => {
  act(() => root.unmount());
  container.remove();
  // A page let go is held for a moment, in case its tab is only drawn anew.
  await new Promise((r) => setTimeout(r, 30));
});

describe("the address of a browser tab", () => {
  it("leaves what is being typed alone while the page before it loads", async () => {
    await go("localhost:3000");
    type("localhost:3000/ord");
    navigated("http://localhost:3000/products");
    expect(input().value).toBe("localhost:3000/ord");
    expect(useBrowserUrls.getState().urls["browser-1"]).toBe("http://localhost:3000/products");

    await go("localhost:3000/orders");
    navigated("http://localhost:3000/orders/");
    expect(input().value).toBe("http://localhost:3000/orders/");
  });

  it("follows the page again once the address is left", async () => {
    await go("localhost:3000");
    type("localhost:3000/ord");
    act(() => input().blur());
    navigated("http://localhost:3000/cart");
    expect(input().value).toBe("http://localhost:3000/cart");
  });
});

describe("an address that turns out to be a file", () => {
  const downloads = (tab: string) =>
    act(() => h.listeners.forEach((fn) => fn({ tab, phase: "started" } as never)));

  it("gives way to the page that's still there", async () => {
    await go("localhost:3000");
    navigated("http://localhost:3000/orders");
    await go("localhost:3000/orders.csv");
    downloads("browser-2");
    expect(input().value).toBe("localhost:3000/orders.csv");
    downloads("browser-1");
    expect(input().value).toBe("http://localhost:3000/orders");
  });
});

describe("Esc in the address", () => {
  const press = () => act(() => void input().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  // The first closes the list of suggestions.
  const esc = () => {
    press();
    press();
  };

  it("puts the page's own address back and follows the page again", async () => {
    await go("localhost:3000");
    navigated("http://localhost:3000/products");
    type("localhost:3001/docs");
    esc();
    expect(input().value).toBe("http://localhost:3000/products");
    navigated("http://localhost:3000/cart");
    expect(input().value).toBe("http://localhost:3000/cart");
    expect(called("NavigateBrowser")).toEqual([]);
  });

  it("empties it in a tab with no page yet", () => {
    type("localhost:3001/docs");
    esc();
    expect(input().value).toBe("");
  });
});

describe("text that is no address", () => {
  it("is said to be none, and opens nothing", async () => {
    await go("192.168.1.20:99999");
    expect(h.errors).toEqual(["192.168.1.20:99999 isn't an address lpm can open"]);
    expect(called("OpenBrowser")).toEqual([]);
  });
});

describe("an address with no server behind it", () => {
  beforeEach(() => {
    h.down = true;
  });

  it("says so in a new tab, without opening a blank page", async () => {
    await go("localhost:3999/admin");
    expect(h.asked).toEqual([["http://localhost:3999/admin", false]]);
    expect(h.errors).toEqual(["Nothing is running at localhost:3999"]);
    expect(called("OpenBrowser")).toEqual([]);
    expect(container.textContent).toContain("Search the web");
    expect(useBrowserUrls.getState().urls["browser-1"]).toBeUndefined();
  });

  it("opens once the server is up", async () => {
    await go("localhost:3999");
    h.down = false;
    await go("localhost:3999");
    expect(called("OpenBrowser").map(([, url]) => url)).toEqual(["http://localhost:3999"]);
  });
});
