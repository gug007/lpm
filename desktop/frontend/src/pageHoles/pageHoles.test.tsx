// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  windows: false,
  cuts: [] as { holes: unknown[]; through: boolean; dim: number }[],
  stills: [] as string[],
}));

vi.mock("../../bridge/commands", () => ({
  CutPages: async (cut: (typeof h.cuts)[number]) => void h.cuts.push(cut),
  CanCutPages: async () => true,
  PageStill: async (id: string) => {
    h.stills.push(id);
    return "abc";
  },
}));
vi.mock("../platform", () => ({
  isMac: true,
  get isWindows() {
    return h.windows;
  },
}));

import { useOverlay, useOverlayStore } from "../store/overlay";
import { usePageHoles } from "./pageHoles";
import { useLivePage } from "./useLivePage";

let container: HTMLDivElement;
let root: Root;
let page: ReturnType<typeof useLivePage>;

function Page({ active = true }: { active?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  page = useLivePage("browser-1", ref, active);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (el) el.getBoundingClientRect = () => new DOMRect(200, 100, 600, 400);
      }}
    />
  );
}

function Popup({ floating }: { floating?: boolean }) {
  useOverlay(true, { floating });
  return null;
}

function portal(x: number, style = "", data: Record<string, string> = {}) {
  const el = document.createElement("div");
  el.setAttribute("style", `position: fixed; background-color: rgb(9, 9, 9); ${style}`);
  el.getBoundingClientRect = () => new DOMRect(x, 150, 100, 50);
  Object.assign(el.dataset, data);
  return el;
}

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 60)));
const render = async (ui: React.ReactNode) => {
  await act(async () => root.render(ui));
  await settle();
};
const last = () => h.cuts[h.cuts.length - 1];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  h.windows = false;
  h.cuts = [];
  h.stills = [];
  usePageHoles.setState({ cuts: true, dimmed: false });
  container = document.createElement("div");
  container.id = "root";
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await settle();
  document.body.replaceChildren();
});

describe("holes in a page", () => {
  it("asks for nothing while no popup is open", async () => {
    await render(<Page />);
    expect(h.cuts).toEqual([]);
    expect(page.shown).toBe(true);
  });

  it("cuts a hole for a popup over the page and closes it after", async () => {
    await render(<Page />);
    const menu = portal(300);
    document.body.append(menu);
    await settle();
    expect(last().holes).toEqual([{ x: 300, y: 150, width: 100, height: 50, radius: 0 }]);
    menu.remove();
    await settle();
    expect(last()).toEqual({ holes: [], through: false, dim: 0 });
  });

  it("cuts nothing for a popup beside the page, but hears when the pointer leaves it", async () => {
    await render(<Page />);
    document.body.append(portal(20));
    await settle();
    expect(last()).toEqual({ holes: [], through: true, dim: 0 });
  });

  it("leaves the page usable beside one that stays open", async () => {
    await render(<Page />);
    document.body.append(portal(300, "", { staysOpen: "" }));
    await settle();
    expect(last().holes).toHaveLength(1);
    expect(last().through).toBe(false);
  });

  it("gives the page its pointer back when a click on it leaves the popup open", async () => {
    await render(<Page />);
    document.body.append(portal(300));
    await settle();
    expect(last().through).toBe(true);
    container.firstElementChild?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await act(() => new Promise<void>((r) => setTimeout(r, 500)));
    expect(last().holes).toHaveLength(1);
    expect(last().through).toBe(false);
  });

  it("hands the whole page's clicks to the app while a menu is open, not for a floating dialog", async () => {
    await render([<Page key="p" />, <Popup key="m" />]);
    expect(page.shown).toBe(true);
    expect(last().through).toBe(true);
    await render([<Page key="p" />, <Popup key="f" floating />]);
    expect(last().through).toBe(false);
    expect(useOverlayStore.getState().count).toBe(1);
  });

  it("makes the page whole again when it leaves the screen", async () => {
    await render(<Page />);
    document.body.append(portal(300));
    await settle();
    await render(<Page active={false} />);
    expect(last().holes).toEqual([]);
  });

  it("hides the page under any popup where it can't be cut", async () => {
    usePageHoles.setState({ cuts: false });
    await render([<Page key="p" />, <Popup key="m" />]);
    expect(page.shown).toBe(false);
    expect(h.cuts).toEqual([]);
  });

  it("darkens the page with a dialog, or on Windows swaps in its picture", async () => {
    const dialog = portal(0, "background-color: transparent");
    dialog.append(portal(0, "background-color: rgba(0, 0, 0, 0.4)", { modalBackdrop: "" }));
    dialog.append(portal(300, "", { modalBox: "" }));
    await render(<Page />);
    document.body.append(dialog);
    await settle();
    expect(last().dim).toBe(0.4);
    expect(page).toEqual({ shown: true, still: null, backing: "#000" });
    dialog.remove();
    await settle();

    h.windows = true;
    await render(<Page key="windows" />);
    document.body.append(dialog);
    await settle();
    expect(h.stills).toEqual(["browser-1"]);
    expect(page).toEqual({ shown: false, still: "data:image/jpeg;base64,abc", backing: undefined });
    dialog.remove();
    await settle();
    expect(page.shown).toBe(true);
  });
});
