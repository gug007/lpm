// @vitest-environment happy-dom
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PopupContent } from "./popupTypes";

const h = vi.hoisted(() => ({
  calls: [] as unknown[][],
  app: null as unknown as PopupContent,
  dark: true,
  asked: new Set<(p: unknown) => void>(),
}));

vi.mock("../../bridge/commands", () => {
  const record = (name: string) => (...args: unknown[]) => {
    h.calls.push([name, ...args]);
    return Promise.resolve();
  };
  const names = ["PopupViewOpen", "PopupViewClose", "PopupViewPlace", "PopupViewPush", "PopupViewReply", "CutPages"];
  return {
    ...Object.fromEntries(names.map((n) => [n, record(n)])),
    ActionApp: async () => h.app,
    ActionPopup: async () => null,
    HtmlPreviewRoot: async () => "tok",
    CanCutPages: async () => true,
    PageStill: async () => null,
  };
});
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: (p: unknown) => void) => {
    if (name === "popup-view-message") h.asked.add(fn);
    return () => h.asked.delete(fn);
  },
}));
vi.mock("../platform", async (original) => ({
  ...(await original<typeof import("../platform")>()),
  isMac: true,
  isLinux: false,
  isWindows: false,
}));
vi.mock("./popupTheme", () => {
  const [dark, light] = ["dark", "light"].map((mode) => ({ mode, colors: {} }));
  return { POPUP_FONT: "sans-serif", hexColor: () => "#262626", usePopupTheme: () => (h.dark ? dark : light) };
});

import { AppTabView } from "./AppTabView";

let container: HTMLDivElement;
let root: Root;

const called = (name: string) => h.calls.filter(([n]) => n === name).map(([, ...args]) => args);
const opened = () => called("PopupViewOpen").map(([id]) => id);
const closed = () => called("PopupViewClose").map(([id]) => id);
const tab = (active = true) => (
  <AppTabView tabId="app-1" project="shop" actionName="sales" action={null} label="Sales" active={active} />
);
const draw = async (ui: ReactNode) => {
  await act(async () => root.render(<StrictMode>{ui}</StrictMode>));
  // happy-dom reports no sizes by itself.
  window.dispatchEvent(new Event("resize"));
  await act(() => new Promise<void>((r) => setTimeout(r, 40)));
};

beforeEach(() => {
  h.calls.length = 0;
  h.dark = true;
  h.app = { refresh: 0, html: "<p>Sales</p>", file: "/shop/sales.html", data: 1, updatedAt: 1 };
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 100, 600, 400));
  container = document.createElement("div");
  container.id = "root";
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await draw(null);
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe("an app's tab drawn anew in another pane", () => {
  it("keeps its page through a split and back", async () => {
    await draw(tab());
    expect(opened()).toHaveLength(1);
    const [id] = opened();
    h.calls.length = 0;

    await draw(<section>{tab()}</section>);
    await draw(tab());
    expect(opened()).toEqual([]);
    expect(closed()).toEqual([]);
    expect(called("PopupViewPush")).toEqual([]);
    expect(called("PopupViewPlace").map(([placed]) => placed)).toContain(id);
  });

  it("hands new data and answers to the same page after", async () => {
    await draw(tab());
    const [id] = opened();
    await draw(<section>{tab()}</section>);
    h.calls.length = 0;
    h.app = { ...h.app, data: 2, updatedAt: 2 };
    await draw(<section>{tab(false)}</section>);
    await draw(<section>{tab()}</section>);
    expect(called("PopupViewPush")).toEqual([[id, JSON.stringify({ data: 2, text: "", error: "" })]]);
    act(() => h.asked.forEach((fn) => fn({ id, message: { lpmRun: { id: "r1", action: "ship" } } })));
    await draw(<section>{tab()}</section>);
    expect(called("PopupViewReply").map(([to]) => to)).toEqual([id]);
  });

  it("waits out of sight at its last size when another tab is in front there", async () => {
    await draw(tab());
    const [id] = opened();
    h.calls.length = 0;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 0, 0));
    await draw(<section>{tab(false)}</section>);
    const placed = called("PopupViewPlace");
    expect(placed[placed.length - 1]).toEqual([id, { x: -32000, y: -32000, width: 600, height: 400 }]);
    expect(closed()).toEqual([]);
  });

  it("starts over for a page that changed, or a new theme", async () => {
    await draw(tab());
    h.app = { ...h.app, html: "<p>Orders</p>", updatedAt: 2 };
    await draw(<section>{tab()}</section>);
    expect(opened()).toHaveLength(2);
    expect(closed()).toEqual([opened()[0]]);

    h.dark = false;
    await draw(tab());
    expect(opened()).toHaveLength(3);
    expect(closed()).toEqual(opened().slice(0, 2));
  });

  it("closes its page once when the tab itself closes", async () => {
    await draw(tab());
    await draw(<section>{tab()}</section>);
    const [id] = opened();
    await draw(null);
    expect(closed()).toEqual([id]);
    await draw(tab());
    expect(opened()).toHaveLength(2);
  });
});
