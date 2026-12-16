// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PlacedPin } from "../../conversation/chatPins";
import { ConversationPinsBar } from "./ConversationPinsBar";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { ChatPins } from "./useChatPins";

const starts: Record<string, number> = { a: 100, b: 700, c: 1300 };
const placed: PlacedPin[] = [
  { pin: { id: "a", label: "Plan", preview: "Retry each chunk." }, row: "a" },
  { pin: { id: "b", label: "Three risks" }, row: "b" },
  { pin: { id: "c", label: "The endpoint" }, row: "c" },
];

let host: HTMLDivElement;
let root: Root;
let scroller: HTMLDivElement;
const toOffset = vi.fn();
const place = {
  current: { startOf: (id: string) => starts[id], startOfEntry: () => undefined, toOffset } as unknown as ConversationRowsPlace,
};
const pins = (over: Partial<ChatPins> = {}): ChatPins => ({
  placed,
  pinned: new Set(),
  arrived: undefined,
  finding: null,
  goTo: vi.fn((id: string) => scrollTo(starts[id] - 12)),
  unpin: vi.fn(),
  toggle: undefined,
  ...over,
});

function scrollTo(top: number) {
  scroller.scrollTop = top;
  scroller.dispatchEvent(new Event("scroll"));
}

const show = (value: ChatPins) =>
  act(() => root.render(<ConversationPinsBar pins={value} scroller={{ current: scroller }} place={place} zoom={1} />));
const go = () => host.querySelector<HTMLButtonElement>('[title="Go to this pin"]')!;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  host.className = "conversation-surface";
  document.body.appendChild(host);
  root = createRoot(host);
  scroller = document.createElement("div");
  toOffset.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("shows the pin above the screen, and goes back through them and round again", () => {
  show(pins());
  act(() => scrollTo(2000));
  expect(go().getAttribute("aria-label")).toBe("Go to pin 3 of 3: The endpoint");
  const labels = [0, 1, 2].map(() => {
    act(() => go().click());
    return go().getAttribute("aria-label");
  });
  expect(labels).toEqual([
    "Go to pin 2 of 3: Three risks",
    "Go to pin 1 of 3: Plan",
    "Go to pin 3 of 3: The endpoint",
  ]);
});

it("lists every pin, to go to or unpin", () => {
  const value = pins();
  show(value);
  act(() => host.querySelector<HTMLButtonElement>('[aria-label="All pins"]')!.click());
  const unpins = host.querySelectorAll<HTMLButtonElement>('[aria-label="Unpin"]');
  expect(unpins).toHaveLength(3);
  act(() => unpins[1].click());
  expect(value.unpin).toHaveBeenCalledWith("b");
  const row = [...host.querySelectorAll("button")].find((b) => b.textContent === "Plan")!;
  act(() => row.click());
  expect(value.goTo).toHaveBeenCalledWith("a");
  expect(host.querySelector('[aria-label="Unpin"]')).toBeNull();
});

it("takes a pin that isn't loaded yet as above everything", () => {
  show(pins({ placed: [{ pin: { id: "old", label: "Long ago" } }, ...placed] }));
  act(() => scrollTo(50));
  expect(go().getAttribute("aria-label")).toBe("Go to pin 1 of 4: Long ago");
});

it("keeps what's on screen in place as it comes and goes", () => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(49);
  scroller.scrollTop = 500;
  show(pins());
  expect(toOffset).toHaveBeenLastCalledWith(549);
  scroller.scrollTop = 549;
  act(() => root.render(null));
  expect(toOffset).toHaveBeenLastCalledWith(500);
  vi.restoreAllMocks();
});
