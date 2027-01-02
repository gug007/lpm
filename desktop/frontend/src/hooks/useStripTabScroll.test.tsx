// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HELD_TABS_ATTR } from "./useHiddenTabs";
import { useStripTabScroll } from "./useStripTabScroll";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const WIDTH = 400;
let resize: (target: Element) => void;
let root: Root | null = null;

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: (entries: { target: Element }[]) => void) {
        resize = (target) => callback([{ target }]);
      }
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
});

type Name = "service" | "pinned" | "other";
type Places = Record<Name, number>;

// A 400px strip of 1000px: a service, a held group with one tab, another tab,
// each 80px wide and at the place given in the strip's view.
function strip(at: Places, scrollLeft: number, active?: Name) {
  const el = document.createElement("div");
  const row = document.createElement("div");
  const group = document.createElement("div");
  group.setAttribute(HELD_TABS_ATTR, "true");
  const tabs = {
    service: document.createElement("button"),
    pinned: document.createElement("button"),
    other: document.createElement("button"),
  };
  group.append(tabs.pinned);
  row.append(tabs.service, group, tabs.other);
  el.append(row);
  if (active) tabs[active].setAttribute("data-active-tab", "true");
  const places = { ...at };
  el.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, 24);
  for (const name of Object.keys(tabs) as Name[]) {
    tabs[name].getBoundingClientRect = () => new DOMRect(places[name], 0, 80, 24);
  }
  let groupWidth = 100;
  Object.defineProperty(group, "offsetWidth", { get: () => groupWidth });
  Object.defineProperty(el, "clientWidth", { value: WIDTH });
  Object.defineProperty(el, "scrollWidth", { value: 1000 });
  el.scrollLeft = scrollLeft;
  const scrolls: number[] = [];
  el.scrollTo = ((to: ScrollToOptions) => scrolls.push(to.left!)) as typeof el.scrollTo;

  const ref = { current: el };
  let scroll!: ReturnType<typeof useStripTabScroll>;
  function Probe() {
    scroll = useStripTabScroll(ref, 44, []);
    return null;
  }
  root = createRoot(document.createElement("div"));
  const render = () => act(() => root!.render(<Probe />));
  render();
  const widenGroup = (width: number) => {
    groupWidth = width;
    render();
    resize(row);
  };
  return { el, row, places, scrolls, widenGroup, show: (name: Name) => scroll(tabs[name]) };
}

it("leaves a pinned tab held at the start where it is", () => {
  const s = strip({ service: -200, pinned: 4, other: 120 }, 300);
  s.show("pinned");
  expect(s.scrolls).toEqual([]);
});

it("brings back a pinned tab pushed past the end by the services", () => {
  const s = strip({ service: 0, pinned: 380, other: 500 }, 0);
  s.show("pinned");
  expect(s.scrolls).toEqual([104]);
});

it("leaves a service in view alone, since no pinned tab covers it", () => {
  const s = strip({ service: 60, pinned: 250, other: 350 }, 20);
  s.show("service");
  expect(s.scrolls).toEqual([]);
});

it("brings another tab out from under the pinned ones", () => {
  const s = strip({ service: -300, pinned: 4, other: 60 }, 300);
  s.show("other");
  expect(s.scrolls).toEqual([216]);
});

it("keeps the active tab in view as the tabs before it get wider", () => {
  const s = strip({ service: 0, pinned: 250, other: 340 }, 0, "pinned");
  s.places.pinned = 330;
  resize(s.row);
  expect(s.scrolls).toEqual([54]);
});

it("lets a strip scrolled away by hand be, until it gets narrower", () => {
  const s = strip({ service: 0, pinned: 250, other: 340 }, 0, "pinned");
  s.places.pinned = 390;
  s.el.dispatchEvent(new Event("wheel"));
  s.el.dispatchEvent(new Event("scroll"));
  resize(s.row);
  expect(s.scrolls).toEqual([]);
  resize(s.el);
  expect(s.scrolls).toEqual([114]);
});

it("stays where it was scrolled by hand when a pinned tab gets wider", () => {
  const s = strip({ service: -200, pinned: 4, other: 200 }, 300, "other");
  s.places.other = 420;
  s.el.dispatchEvent(new Event("wheel"));
  s.el.dispatchEvent(new Event("scroll"));
  s.widenGroup(140);
  expect(s.scrolls).toEqual([]);
});
