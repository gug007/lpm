// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  inspect: vi.fn(async () => {}),
  outside: vi.fn(async () => {}),
  resized: new Set<() => void>(),
}));
vi.mock("../../peer/projectPorts", () => ({ openPageOutside: h.outside }));
vi.mock("../../../bridge/commands", () => ({ InspectBrowser: h.inspect, PageErrors: async () => null }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../platform", async (original) => ({
  ...(await original<typeof import("../../platform")>()),
  isWindows: false,
}));

import { useBrowserUrls } from "../../store/browserUrls";
import { useBrowserWidths } from "../../store/browserWidths";
import { BrowserToolbar } from "./BrowserToolbar";
import type { PagePick } from "./usePickInBrowser";

// What the parts take up: Back, Forward, Reload and the gaps, then the tools
// side by side or behind their button.
const REST = 120;
const SPREAD = 160;
const MENU = 28;
let spread = SPREAD;
let pane = 700;
let host: HTMLDivElement;
let root: Root;
const toggle = vi.fn(async () => {});
const toggleDark = vi.fn();
const step = vi.fn();
const pick = (picking = false) => ({ picking, toggle, target: null, choices: [] }) as unknown as PagePick;

class Resized {
  constructor(private fn: () => void) {}
  observe() {
    h.resized.add(this.fn);
  }
  disconnect() {
    h.resized.delete(this.fn);
  }
}

const more = () => host.querySelector<HTMLButtonElement>('button[aria-label^="Page tools"]');
const rows = () => [...host.querySelectorAll<HTMLButtonElement>("[data-context-menu] button")];
const row = (label: string) => rows().find((r) => r.textContent?.startsWith(label))!;
const toolsWidth = () => (more() ? MENU : spread);

function draw(props: { picking?: boolean; fit?: number | null; level?: number; disabled?: boolean } = {}) {
  act(() =>
    root.render(
      <BrowserToolbar
        id="browser-1"
        projectName="shop"
        loading={null}
        onBack={() => {}}
        onForward={() => {}}
        onReload={() => {}}
        onStop={() => {}}
        disabled={props.disabled ?? false}
        fit={props.fit ?? null}
        zoom={{ level: props.level ?? 1, step }}
        pick={pick(props.picking)}
        dark
        onToggleDark={toggleDark}
      >
        <input data-field />
      </BrowserToolbar>,
    ),
  );
}

const resize = (width: number) => {
  pane = width;
  act(() => [...h.resized].forEach((fn) => fn()));
};

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", Resized);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return Math.round(this.querySelector(":scope > [data-field]") ? Math.max(0, pane - REST - toolsWidth()) : toolsWidth());
  });
  useBrowserWidths.setState({ widths: {} });
  pane = 700;
  spread = SPREAD;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  toggle.mockClear();
  toggleDark.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the browser toolbar in a narrow pane", () => {
  it("folds its tools once the address would get less than 120 px, and back", () => {
    draw();
    expect(more()).toBeNull();
    resize(REST + SPREAD + 120);
    expect(more()).toBeNull();
    resize(REST + SPREAD + 119);
    expect(more()).not.toBeNull();
    expect(host.querySelector('[aria-label="Tablet width, 768 px"]')).toBeNull();
    expect(["Back", "Forward", "Reload"].every((n) => host.querySelector(`[aria-label="${n}"]`))).toBe(true);
    resize(REST + SPREAD + 119);
    expect(more()).not.toBeNull();
    resize(REST + SPREAD + 122);
    expect(more()).toBeNull();
  });

  it("settles at every width, whatever the whole pixels it's told round away", () => {
    draw();
    for (spread = 229; spread <= 231; spread += 0.125) {
      for (let field = 117; field <= 123; field += 0.125) resize(REST + spread + field);
    }
    spread = 230.125;
    resize(REST + spread + 119.375);
    expect(more()).not.toBeNull();
  });

  it("offers every tool by name, with the page's width checked", () => {
    draw();
    resize(290);
    act(() => more()!.click());
    expect(rows().map((r) => r.textContent)).toEqual([
      "Full width", "Tablet width, 768 px", "Phone width, 390 px", "Pick an element", "Inspect the page",
      "Open in your default browser", "Switch browser to light",
    ]);
    expect(row("Full width").getAttribute("aria-checked")).toBe("true");
    act(() => row("Tablet").click());
    expect(useBrowserWidths.getState().widths).toEqual({ "browser-1": 768 });
    expect(rows()).toEqual([]);

    act(() => more()!.click());
    expect(row("Tablet").getAttribute("aria-checked")).toBe("true");
    act(() => row("Pick").click());
    expect(toggle).toHaveBeenCalledTimes(1);
    act(() => more()!.click());
    act(() => row("Inspect").click());
    expect(h.inspect).toHaveBeenCalledWith("browser-1");
    act(() => more()!.click());
    act(() => row("Switch").click());
    expect(toggleDark).toHaveBeenCalledTimes(1);
  });

  it("leaves only the theme to a tab with no page", () => {
    draw({ disabled: true });
    resize(290);
    act(() => more()!.click());
    expect(rows().filter((r) => !r.disabled).map((r) => r.textContent)).toEqual(["Switch browser to light"]);
  });

  it("says how small a page wider than the pane is drawn, and lists a dragged width", () => {
    useBrowserWidths.setState({ widths: { "browser-1": 768 } });
    draw({ fit: 280 / 768 });
    expect(host.textContent).toContain("768 at 36%");
    resize(290);
    expect(more()!.title).toBe("Page tools. Page width 768 at 36%");
    act(() => more()!.click());
    expect(row("Tablet").textContent).toContain("768 at 36%");
    act(() => useBrowserWidths.getState().setWidth("browser-1", 510));
    expect(row("510 px").getAttribute("aria-checked")).toBe("true");
  });

  it("opens the very address of the page in the default browser", () => {
    useBrowserUrls.setState({ urls: { "browser-1": "http://localhost:3000/cart?step=2" } });
    draw();
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Open in your default browser"]')!.click());
    resize(290);
    act(() => more()!.click());
    act(() => row("Open in your default browser").click());
    expect(h.outside.mock.calls).toEqual(Array(2).fill(["shop", "http://localhost:3000/cart?step=2"]));
  });

  it("shows the zoom only while it isn't 100%, folded or not, and a click takes it back", () => {
    const level = () => host.querySelector<HTMLButtonElement>('[aria-label$="Back to 100%"]');
    draw();
    expect(level()).toBeNull();
    draw({ level: 1.3 });
    expect(level()!.textContent).toBe("130%");
    resize(290);
    act(() => level()!.click());
    expect(step).toHaveBeenCalledWith(0);
  });

  it("keeps the pick in view while one is running", () => {
    draw({ picking: true });
    resize(290);
    expect(host.querySelector('[aria-label="Stop picking"]')).not.toBeNull();
    act(() => more()!.click());
    act(() => row("Stop picking").click());
    expect(toggle).toHaveBeenCalledTimes(1);
  });
});
