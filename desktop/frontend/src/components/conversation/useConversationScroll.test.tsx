// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";
import { useConversationScroll, type ConversationScroll } from "./useConversationScroll";

vi.mock("../../conversation/seen", () => ({ markSeen: vi.fn() }));

const PANE = 400;
const heights = new Map<string, number>();
let shown: ConversationItem[] = [];
let scroll: ConversationScroll;
let root: Root;
const scroller = { current: document.createElement("div") };
const el = scroller.current;

const startOf = (id: string) =>
  shown.slice(0, shown.findIndex((item) => item.id === id)).reduce((sum, item) => sum + heights.get(item.id)!, 0);
const total = () => shown.reduce((sum, item) => sum + heights.get(item.id)!, 0);
const put = (top: number) => (el.scrollTop = Math.max(0, Math.min(top, total() - PANE)));
Object.defineProperty(el, "clientHeight", { get: () => PANE });
Object.defineProperty(el, "scrollHeight", { get: total });

const place = {
  current: {
    toEnd: () => put(total()),
    toEntry: (id: string) => {
      put(startOf(id));
      return true;
    },
  } as unknown as ConversationRowsPlace,
};

function Probe({ items, live }: { items: ConversationItem[]; live: boolean }) {
  shown = items;
  scroll = useConversationScroll(scroller, "", items, true, live, live, true, 1, place);
  return null;
}

const draw = (items: ConversationItem[], live: boolean) => act(() => root.render(<Probe items={items} live={live} />));
const entry = (id: string, kind: "prompt" | "text", height: number) => {
  heights.set(id, height);
  return { id, kind, text: id } as ConversationItem;
};
const scrollTo = (top: number) =>
  act(() => {
    put(top);
    scroll.onScroll();
  });

const earlier = [entry("p0", "prompt", 50), entry("a0", "text", 900), entry("p1", "prompt", 50)];
const working = [...earlier, entry("w1", "text", 60)];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement("div"));
  shown = working;
  put(total());
  draw(working, true);
  act(() => scroll.onScroll());
});

afterEach(() => act(() => root.unmount()));

describe("a reply that ends a turn", () => {
  it("lands on its first line when it's taller than the pane", () => {
    const done = [...working, entry("a1", "text", 1000)];
    draw(done, true);
    expect(el.scrollTop).toBe(total() - PANE);
    draw(done, false);
    expect(el.scrollTop).toBe(startOf("a1"));
    expect([scroll.atEnd, scroll.newCount]).toEqual([false, 0]);

    act(() => scroll.onRowsResize());
    expect(el.scrollTop).toBe(startOf("a1"));
    act(() => scroll.jumpToEnd());
    expect(el.scrollTop).toBe(total() - PANE);
    draw([...done], false);
    expect(el.scrollTop).toBe(total() - PANE);
  });

  it("lands on its end when it fits", () => {
    draw([...working, entry("a1", "text", 300)], false);
    expect(el.scrollTop).toBe(total() - PANE);
    expect(scroll.atEnd).toBe(true);
  });

  it("leaves a reader who had scrolled up where they were", () => {
    scrollTo(300);
    draw([...working, entry("a1", "text", 1000)], false);
    expect(el.scrollTop).toBe(300);
  });

  it("follows the end again from the next prompt on", () => {
    const done = [...working, entry("a1", "text", 1000)];
    draw(done, false);
    draw([...done, entry("p2", "prompt", 50)], true);
    expect(el.scrollTop).toBe(total() - PANE);
  });

  it("opens a finished chat at its end", () => {
    act(() => root.unmount());
    root = createRoot(document.createElement("div"));
    shown = [...working, entry("a1", "text", 1000)];
    put(total());
    draw(shown, false);
    expect(el.scrollTop).toBe(total() - PANE);
  });
});
