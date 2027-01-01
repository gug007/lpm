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
  errors: new Set<(p: unknown) => void>(),
  keys: new Set<(p: unknown) => void>(),
  startFix: vi.fn(),
  copied: vi.fn(async (_text: string) => true),
}));

vi.mock("../../bridge/commands", () => {
  const record = (name: string) => (...args: unknown[]) => {
    h.calls.push([name, ...args]);
    return Promise.resolve();
  };
  const names = ["PopupViewOpen", "PopupViewClose", "PopupViewPlace", "PopupViewPush", "PopupViewReply", "CutPages"];
  return {
    ...Object.fromEntries(names.map((n) => [n, record(n)])),
    ActionApp: async (...args: unknown[]) => {
      h.calls.push(["ActionApp", ...args]);
      return h.app;
    },
    FindInBrowser: async (...args: unknown[]) => {
      h.calls.push(["FindInBrowser", ...args]);
      return { index: 0, count: 2, capped: false };
    },
    PageErrors: async () => ({ errors: [], more: 0 }),
    ClearPageErrors: async () => {},
    ForgetPageErrors: async () => {},
    FramedPageErrors: async () => {},
    ActionPopup: async () => null,
    HtmlPreviewRoot: async () => "tok",
    CanCutPages: async () => true,
    PageStill: async () => null,
  };
});
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: (p: unknown) => void) => {
    const heard = name === "popup-view-message" ? h.asked : name === "browser-errors-changed" ? h.errors : name === "browser-key" ? h.keys : null;
    heard?.add(fn);
    return () => heard?.delete(fn);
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

vi.mock("../ciFix", () => ({ startFix: h.startFix }));
vi.mock("../copyToClipboard", () => ({ copyToClipboard: h.copied }));
vi.mock("../components/FixWithAgentItems", () => ({
  FixWithAgentItems: ({ onFix }: { onFix: (o: unknown) => void }) => (
    <button data-fix onClick={() => onFix({ id: "claude" })}>
      Fix with Claude
    </button>
  ),
}));

import { pressInBrowser } from "../browserKeys";
import type { PaneLeaf } from "../paneTree";
import { AppTabView } from "./AppTabView";

let container: HTMLDivElement;
let root: Root;

const called = (name: string) => h.calls.filter(([n]) => n === name).map(([, ...args]) => args);
const opened = () => called("PopupViewOpen").map(([id]) => id);
const closed = () => called("PopupViewClose").map(([id]) => id);
const tab = (active = true) => (
  <AppTabView tabId="app-1" project="shop" actionName="sales" action={null} label="Sales" active={active} />
);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const draw = async (ui: ReactNode) => {
  await act(async () => root.render(<StrictMode>{ui}</StrictMode>));
  // happy-dom reports no sizes by itself.
  window.dispatchEvent(new Event("resize"));
  await wait(40);
};

beforeEach(() => {
  // Find counts again by itself a moment after it opens: on a slow machine's real
  // clock, that lands between two key presses.
  vi.useFakeTimers();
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
  vi.useRealTimers();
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

const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name);
const click = async (name: string) => {
  act(() => button(name)!.click());
  await wait(40);
};

describe("a mini app's page that can't be made", () => {
  const failed = { source: "./sales.sh", command: true, ended: "exited with 1", said: "Error: no database" };
  const broken: PopupContent = {
    refresh: 0,
    data: null,
    updatedAt: 1,
    error: "The page's command exited with 1: Error: no database.",
    failed,
  };

  it("names the command and its error, and hands both to an agent", async () => {
    h.app = broken;
    await draw(tab());
    const alert = container.querySelector("[role=alert]")!;
    expect(alert.textContent).toContain("Sales couldn’t load");
    expect(alert.textContent).toContain("its command exited with 1");
    expect(alert.querySelector(".select-text")!.textContent).toBe("$ ./sales.shError: no database");
    await click("Copy error");
    expect(h.copied).toHaveBeenCalledWith("$ ./sales.sh\nError: no database");
    await click("Fix");
    act(() => document.querySelector<HTMLButtonElement>("[data-fix]")!.click());
    expect(h.startFix).toHaveBeenCalledWith("shop", { id: "claude" }, expect.stringContaining("`./sales.sh` exited with 1"));
  });

  it("runs it again, and shows the page once it works", async () => {
    h.app = broken;
    await draw(tab());
    h.calls.length = 0;
    h.app = { refresh: 0, html: "<p>Sales</p>", data: 1, updatedAt: 2 };
    await click("Try again");
    expect(called("ActionApp")).toEqual([["shop", "sales", true]]);
    expect(container.querySelector("[role=alert]")).toBeNull();
    expect(opened()).toHaveLength(1);
  });

  it("keeps what only waits as plain words", async () => {
    h.app = { refresh: 0, data: null, updatedAt: 1, error: "This page waits until you allow it in lpm." };
    await draw(tab());
    expect(container.querySelector("[role=alert]")).toBeNull();
    expect(container.textContent).toContain("This page waits until you allow it in lpm.");
    expect(button("Try again")).toBeUndefined();
  });
});

describe("the errors of a mini app's page", () => {
  const report = async (count: number) => {
    act(() => h.errors.forEach((fn) => fn({ id: `popup-${opened().at(-1)}`, count })));
    await wait(0);
  };

  it("are counted in its bar, and nothing is there without one", async () => {
    await draw(tab());
    expect(button("1 error on this page")).toBeUndefined();
    await report(1);
    expect(button("1 error on this page")).toBeDefined();
  });

  it("go with a refresh, which starts the page over", async () => {
    await draw(tab());
    await report(2);
    const before = opened().length;
    await click("Refresh");
    expect(opened().length).toBe(before + 1);
    expect(closed()).toContain(opened()[before - 1]);
    expect(button("2 errors on this page")).toBeUndefined();
  });

  it("leave a page without any open through a refresh", async () => {
    await draw(tab());
    const before = opened().length;
    await click("Refresh");
    expect(opened().length).toBe(before);
  });

  it("are told apart from the document lpm wrote the page into", async () => {
    await draw(tab());
    const origin = called("PopupViewOpen")[0][4] as { name: string; added: number };
    expect(origin.name).toBe("sales.html");
    expect(origin.added).toBeGreaterThan(10);
  });
});

describe("Find over a mini app", () => {
  const pane = { activeTabIdx: 0, tabs: [{ id: "app-1", kind: "app", label: "Sales" }] } as unknown as PaneLeaf;
  const field = () => document.querySelector<HTMLInputElement>('input[aria-label="Find on the page"]');
  const type = async (text: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(), text);
    act(() => void field()!.dispatchEvent(new Event("input", { bubbles: true })));
    await wait(20);
  };
  const key = async (init: KeyboardEventInit) => {
    act(() => void field()!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })));
    await wait(20);
  };
  const open = async () => {
    await draw(tab());
    act(() => void expect(pressInBrowser(pane, "find")).toBe(true));
    await wait(20);
  };
  const asked = () => called("FindInBrowser").map(([, ...question]) => question);

  it("searches its page, and steps through the matches", async () => {
    await open();
    await type("churn");
    expect(called("FindInBrowser").pop()).toEqual([`popup-${opened()[0]}`, "churn", 0, false]);
    expect(document.body.textContent).toContain("1 of 2");
    await key({ key: "Enter" });
    await key({ key: "Enter", shiftKey: true });
    expect(asked().slice(-2)).toEqual([
      ["churn", 1, false],
      ["churn", -1, false],
    ]);
    await key({ key: "Escape" });
    expect(field()).toBeNull();
    expect(asked().pop()).toEqual(["", 0, false]);
  });

  it("opens from the page itself", async () => {
    await draw(tab());
    act(() => h.keys.forEach((fn) => fn({ id: "popup-other", act: "find" })));
    expect(field()).toBeNull();
    act(() => h.keys.forEach((fn) => fn({ id: `popup-${opened()[0]}`, act: "find" })));
    expect(field()).not.toBeNull();
  });

  it("counts again once the page has new data, and leaves it where it's scrolled to", async () => {
    await open();
    await type("churn");
    await wait(1300);
    h.calls.length = 0;
    h.app = { ...h.app, data: 2, updatedAt: 2 };
    await click("Refresh");
    await wait(200);
    expect(asked()).toEqual([["churn", 0, true]]);
  });

  it("leaves zooming alone, and has nothing to search without a page", async () => {
    h.app = { refresh: 0, data: null, updatedAt: 1, error: "No page" };
    await open();
    expect(field()).toBeNull();
    expect(pressInBrowser(pane, "zoomIn")).toBe(false);
  });
});
