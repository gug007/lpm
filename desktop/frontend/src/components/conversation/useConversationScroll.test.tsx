// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationItem } from "../../conversation/types";
import type { ConversationRowsPlace } from "./ConversationRows";
import { markSeen } from "../../conversation/seen";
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
let hidden = false;
Object.defineProperty(el, "clientHeight", { get: () => (hidden ? 0 : PANE) });
Object.defineProperty(el, "scrollHeight", { get: () => (hidden ? 0 : total()) });

const place = {
  current: {
    toEnd: () => put(total()),
    toOffset: put,
    hold: () => {},
    toEntry: (id: string) => {
      put(startOf(id));
      return true;
    },
    startOfEntry: startOf,
  } as unknown as ConversationRowsPlace,
};

function Probe({ items, live, since, loaded = true }: { items: ConversationItem[]; live: boolean; since?: string; loaded?: boolean }) {
  shown = items;
  scroll = useConversationScroll(scroller, "tab", items, loaded, live, live, true, 1, place, undefined, since);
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

describe("a list opened under its button", () => {
  const LINE = 60;
  // The files list `under` px down from the newest entry's top, `height` tall.
  function open(height: number, under: number, linked = true) {
    const last = shown.at(-1)!;
    el.innerHTML = `<div data-rows><button aria-expanded="false">2 files</button></div>`;
    document.body.append(el);
    const button = el.querySelector("button")!;
    const at = (top: number, tall: number) => () => DOMRect.fromRect({ y: top, height: tall });
    el.getBoundingClientRect = at(0, PANE);
    button.getBoundingClientRect = () => at(startOf(last.id) + under - 20 - el.scrollTop, 20)();
    act(() => button.click());
    const list = document.createElement("div");
    list.id = "files";
    list.getBoundingClientRect = () => at(startOf(last.id) + under - el.scrollTop, height)();
    if (linked) button.setAttribute("aria-controls", "files");
    el.append(list);
    heights.set(last.id, heights.get(last.id)! + height);
    act(() => scroll.onRowsResize());
  }
  afterEach(() => {
    el.remove();
    heights.set("w1", 60);
  });

  it("comes into view for a reader at the end, who stays there", () => {
    open(150, LINE);
    expect(el.scrollTop).toBe(total() - PANE);
    expect(scroll.atEnd).toBe(true);
    draw([...working, entry("w2", "text", 90)], true);
    expect(el.scrollTop).toBe(total() - PANE);
  });

  it("stops with its own top under the prompt line when it's taller than the pane", () => {
    open(900, LINE);
    expect(startOf("w1") + LINE - el.scrollTop).toBe(12 + 33);
    expect(scroll.atEnd).toBe(false);
    scrollTo(200);
    act(() => scroll.onRowsResize());
    expect(el.scrollTop).toBe(200);
  });

  it("moves a reader away from the end only as far as it's hidden", () => {
    heights.set("w1", 700);
    scrollTo(startOf("w1") - 100);
    open(100, 80);
    expect(el.scrollTop).toBe(startOf("w1") - 100);
    scrollTo(startOf("w1") - 280);
    open(100, 80);
    expect(startOf("w1") + 180 - el.scrollTop).toBe(PANE - 48);
  });

  it("leaves a step the reader opens where they clicked it", () => {
    const was = el.scrollTop;
    open(150, LINE, false);
    expect(el.scrollTop).toBe(was);
    expect(scroll.atEnd).toBe(false);
  });
});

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

  it("leaves a reader who has read on into it where they are when the next prompt lands", () => {
    const done = [...working, entry("a1", "text", 1000)];
    draw(done, false);
    scrollTo(startOf("a1") + 250);
    draw([...done, entry("p2", "prompt", 50)], true);
    expect(el.scrollTop).toBe(startOf("a1") + 250);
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

describe("a prompt that lands", () => {
  it("is watched by a reader at the end", () => {
    draw([...working, entry("p2", "prompt", 500)], true);
    expect(el.scrollTop).toBe(total() - PANE);
  });

  it("leaves one who has scrolled up where they are", () => {
    scrollTo(300);
    const landed = [...working, entry("p2", "prompt", 50)];
    draw(landed, true);
    draw([...landed, entry("w2", "text", 60)], true);
    expect([el.scrollTop, scroll.atEnd, scroll.newCount]).toEqual([300, false, 2]);
  });

  it("isn't one that was only loaded above, with the earlier entries", () => {
    act(() => root.unmount());
    root = createRoot(document.createElement("div"));
    const steps = [entry("s1", "text", 700), entry("s2", "text", 700)];
    shown = steps;
    put(total());
    draw(steps, true);
    act(() => scroll.onScroll());
    scrollTo(200);
    const loaded = [...earlier, ...steps];
    draw(loaded, true);
    draw([...loaded, entry("s3", "text", 60)], true);
    expect(el.scrollTop).toBe(200);
  });
});

it("leaves a reader who had scrolled up where they were while the chat is out of sight", () => {
  scrollTo(200);
  hidden = true;
  act(() => scroll.onScroll());
  hidden = false;
  draw([...working, entry("w2", "text", 90)], true);
  expect(el.scrollTop).toBe(200);
  expect(scroll.atEnd).toBe(false);
});

it("counts what came in since the reader left, for a chat opened where they were", () => {
  act(() => root.unmount());
  root = createRoot(document.createElement("div"));
  shown = working;
  put(200);
  act(() => root.render(<Probe items={working} live={false} since="a0" />));
  expect(scroll.atEnd).toBe(false);
  expect(scroll.newCount).toBe(2);
  scrollTo(total());
  expect(scroll.newCount).toBe(0);
});

it("takes nothing for read while the chat isn't drawn yet", () => {
  vi.useFakeTimers();
  act(() => root.unmount());
  root = createRoot(document.createElement("div"));
  vi.mocked(markSeen).mockClear();
  act(() => root.render(<Probe items={working} live={false} loaded={false} />));
  act(() => void vi.advanceTimersByTime(5000));
  expect(markSeen).not.toHaveBeenCalled();
  act(() => root.render(<Probe items={working} live={false} />));
  act(() => void vi.advanceTimersByTime(5000));
  expect(markSeen).toHaveBeenCalledWith("tab", "w1");
  vi.useRealTimers();
});
