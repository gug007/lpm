// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ bounds: [] as unknown[][], resized: new Set<() => void>() }));

vi.mock("../../bridge/commands", () => {
  const nothing = () => Promise.resolve();
  const names = [
    "OpenBrowser", "SetBrowserTheme", "NavigateBrowser", "BrowserBack", "BrowserForward", "BrowserReload",
    "InspectBrowser", "LocalServerDown", "HideBrowser", "CloseBrowser", "KeepBrowsers", "PageErrors", "ClearPageErrors",
    "CutPages",
  ];
  return {
    ...Object.fromEntries(names.map((n) => [n, nothing])),
    SetBrowserBounds: (...args: unknown[]) => {
      h.bounds.push(args);
      return Promise.resolve();
    },
  };
});
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../platform", async (original) => ({
  ...(await original<typeof import("../platform")>()),
  isLinux: false,
  isWindows: false,
}));
vi.mock("./browser/PickButton", () => ({ PickButton: () => null }));
vi.mock("./browser/usePickInBrowser", () => ({ usePickInBrowser: () => ({ picking: false }) }));
vi.mock("../peer/projectPorts", () => ({ projectAddress: async (_p: string, url: string) => url }));
vi.mock("../store/settings", () => ({ getSettings: () => ({ browserTheme: "light" }), saveSettings: vi.fn() }));
vi.mock("../theme", () => ({ isDarkTheme: () => false }));

import { setBrowserStartUrl } from "../browserStartUrls";
import { useInterfaceZoom } from "../interfaceZoom";
import { useBrowserWidths } from "../store/browserWidths";
import { BrowserPane } from "./BrowserPane";

const HANDLE = 10;
let PANE = 1010;
let container: HTMLDivElement;
let root: Root;

const tick = () =>
  act(async () => {
    h.resized.forEach((fn) => fn());
    await new Promise<void>((r) => setTimeout(r, 40));
  });
const button = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label^="${name}"]`)!;
const handle = () => container.querySelector<HTMLElement>('[role="separator"]');
const page = () => (handle()?.previousElementSibling ?? null) as HTMLElement | null;
const lastBounds = () => h.bounds.at(-1)!;
const press = async (name: string) => {
  act(() => button(name).click());
  await tick();
};
const drag = async (by: number, release = true) => {
  const at = (type: string, clientX: number) => new MouseEvent(type, { bubbles: true, button: 0, clientX });
  act(() => void handle()!.dispatchEvent(at("mousedown", 700)));
  act(() => void window.dispatchEvent(at("mousemove", 700 + by)));
  await tick();
  if (release) act(() => void window.dispatchEvent(at("mouseup", 700 + by)));
  await tick();
};

const draw = async (id = "browser-1") => {
  await act(async () => root.render(<BrowserPane key={id} id={id} projectName="shop" projectLabel="Shop" active />));
  await tick();
};
const open = async (id = "browser-1") => {
  setBrowserStartUrl(id, "http://localhost:5191/");
  await draw(id);
};

// Nothing is laid out here, so each tick counts as a change of size.
class Resized {
  constructor(private fn: () => void) {}
  observe() {
    h.resized.add(this.fn);
  }
  disconnect() {
    h.resized.delete(this.fn);
  }
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", Resized);
  // Laid out as the browser would: the page centered in the pane, beside the handle.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute("role") === "separator") return new DOMRect(0, 40, HANDLE, 600);
    const set = parseFloat(this.style.width);
    const width = Math.min(set || PANE, set ? PANE - HANDLE : PANE);
    return new DOMRect(set ? (PANE - HANDLE - width) / 2 : 0, 40, width, 600);
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  h.bounds.length = 0;
  PANE = 1010;
  useBrowserWidths.setState({ widths: {} });
  useInterfaceZoom.setState({ zoom: 1 });
  sessionStorage.clear();
});

afterEach(async () => {
  act(() => root.unmount());
  await tick();
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a browser tab's page width", () => {
  it("fills the pane until a size is picked, with nothing to drag", async () => {
    await draw();
    expect(button("Phone").disabled).toBe(true);
    await open("browser-2");
    expect(button("Full").getAttribute("aria-pressed")).toBe("true");
    expect(handle()).toBeNull();
  });

  it("narrows the page itself, and its place with it", async () => {
    await open();
    await press("Phone");
    expect(lastBounds()).toEqual(["browser-1", 305, 40, 390, 600]);
    expect(button("Phone").getAttribute("aria-pressed")).toBe("true");
    await press("Tablet");
    expect(lastBounds()).toEqual(["browser-1", 116, 40, 768, 600]);
    await press("Full");
    expect(lastBounds()).toEqual(["browser-1", 0, 40, PANE, 600]);
    expect(handle()).toBeNull();
  });

  it("is in the page's own pixels, whatever size the interface is", async () => {
    useInterfaceZoom.setState({ zoom: 1.25 });
    await open();
    await press("Phone");
    expect(page()!.style.width).toBe("312px");
    expect(lastBounds()[3]).toBe(390);
  });

  it("follows the handle, and is full again at the pane's edge", async () => {
    await open();
    await press("Phone");
    await drag(60);
    expect(useBrowserWidths.getState().widths["browser-1"]).toBe(510);
    expect(lastBounds()[3]).toBe(510);
    expect(["Full", "Tablet", "Phone"].map((n) => button(n).getAttribute("aria-pressed"))).toEqual(["false", "false", "false"]);
    await drag(400, false);
    expect(handle()).not.toBeNull();
    act(() => void window.dispatchEvent(new MouseEvent("mouseup")));
    await tick();
    expect(handle()).toBeNull();
    expect(useBrowserWidths.getState().widths).toEqual({});
  });

  it("says how wide the page really is when the pane has no room for the width", async () => {
    const label = () => container.querySelector('[aria-label="Page width"]')!.textContent;
    await open();
    await press("Tablet");
    expect(label()).toBe("768");

    PANE = 506;
    await tick();
    expect(label()).toContain("496 of 768");
    expect(label()).toContain("The page is 496 px wide. This pane has no room for 768.");
    expect(button("Tablet").getAttribute("aria-pressed")).toBe("true");
    await press("Phone");
    expect(label()).toBe("390");

    await press("Tablet");
    PANE = 1010;
    await tick();
    expect(label()).toBe("768");
  });

  it("isn't called narrower for the pixel a zoomed interface rounds off", async () => {
    useInterfaceZoom.setState({ zoom: 1.1 });
    await open();
    await press("Tablet");
    expect(container.querySelector('[aria-label="Page width"]')!.textContent).toBe("768");
  });

  it("moves with the arrow keys", async () => {
    await open();
    await press("Phone");
    act(() => void handle()!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })));
    expect(useBrowserWidths.getState().widths["browser-1"]).toBe(380);
  });

  it("is each tab's own, kept through a reload and gone with the tab", async () => {
    await open();
    await press("Phone");
    useBrowserWidths.getState().setWidth("browser-2", 768);
    expect(JSON.parse(sessionStorage.getItem("lpm.browserWidths")!)).toEqual({ "browser-1": 390, "browser-2": 768 });

    await act(async () => root.render(<section><BrowserPane id="browser-1" projectName="shop" projectLabel="Shop" active /></section>));
    await tick();
    expect(page()!.style.width).toBe("390px");

    act(() => root.render(null));
    await tick();
    expect(useBrowserWidths.getState().widths).toEqual({ "browser-2": 768 });
    useBrowserWidths.getState().setWidth("browser-2", null);
    expect(sessionStorage.length).toBe(0);
  });
});
