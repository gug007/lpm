// @vitest-environment happy-dom
import { act, useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isMac } from "../../platform";
import type { HistoryMessage } from "../../store/messageHistory";
import { useHistoryCursor } from "./useHistoryCursor";
import { useHistoryKeys } from "./useHistoryKeys";
import { useHistoryReading } from "./useHistoryReading";

const message = (id: string) => ({ id, text: id }) as HistoryMessage;
const abc = ["a", "b", "c"].map(message);

let container: HTMLDivElement;
let root: Root;
const onPick = vi.fn();
const searchNow = vi.fn();
const onCopy = vi.fn();
const onShowTab = vi.fn();

interface Shown {
  items: HistoryMessage[];
  list?: string;
  settled?: boolean;
  disabled?: boolean;
  // Ids of messages longer than their row.
  long?: string[];
  tab?: boolean;
}

function Harness({ items, list = "all", settled = true, disabled = false, long = [], tab = true }: Shown) {
  const searchRef = useRef<HTMLInputElement>(null);
  const cursor = useHistoryCursor(items, list);
  const reading = useHistoryReading(cursor.message);
  const { report } = reading;
  const id = cursor.message?.id ?? "";
  const cut = long.includes(id);
  useEffect(() => report(id, cut), [report, id, cut]);
  const onKeyDown = useHistoryKeys({
    searchRef,
    cursor,
    reading,
    settled,
    searchNow,
    onPick,
    onCopy,
    onShowTab: tab ? onShowTab : undefined,
    disabled,
  });
  return (
    <div onKeyDown={onKeyDown}>
      <input ref={searchRef} />
      {items.map((m, i) => (
        <p
          key={m.id}
          aria-selected={i === cursor.index}
          data-open={(i === cursor.index && reading.open) || undefined}
          onMouseMove={(e) => cursor.point(m, e)}
        >
          {m.id}
        </p>
      ))}
    </div>
  );
}

const show = (shown: Shown) => act(() => root.render(<Harness {...shown} />));
const highlighted = () => [...container.querySelectorAll('[aria-selected="true"]')].map((el) => el.textContent);

const opened = () => [...container.querySelectorAll("[data-open]")].map((el) => el.textContent);
const field = () => container.querySelector("input")!;

function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  act(() => void field().dispatchEvent(event));
  return event;
}

function pointAt(id: string, screenX: number) {
  const row = [...container.querySelectorAll("p")].find((p) => p.textContent === id)!;
  act(() => void row.dispatchEvent(new MouseEvent("mousemove", { bubbles: true, screenX, screenY: 10 })));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  onPick.mockReset();
  searchNow.mockReset();
  onCopy.mockReset();
  onShowTab.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("picking a message with the keys", () => {
  it("starts on the first message and stops at the ends", () => {
    show({ items: abc });
    expect(highlighted()).toEqual(["a"]);
    press("ArrowUp");
    expect(highlighted()).toEqual(["a"]);
    press("ArrowDown");
    press("ArrowDown");
    press("ArrowDown");
    expect(highlighted()).toEqual(["c"]);
    expect(press("Enter").defaultPrevented).toBe(true);
    expect(onPick.mock.calls).toEqual([[abc[2]]]);
  });

  it("leaves the Enter that ends an IME composition alone", () => {
    show({ items: abc });
    expect(press("Enter", { isComposing: true }).defaultPrevented).toBe(false);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("waits for the search typed last before Enter picks", () => {
    show({ items: abc, settled: false });
    press("Enter");
    expect(searchNow).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    show({ items: [message("d")], list: "searched" });
    expect(onPick.mock.calls.map(([m]) => m.id)).toEqual(["d"]);
  });

  it("does nothing on a later list when typing went on after Enter", () => {
    show({ items: abc, settled: false });
    press("Enter");
    press("x");
    show({ items: abc });
    expect(onPick).not.toHaveBeenCalled();
  });

  it("leaves the keys to a menu open over the list", () => {
    show({ items: abc, disabled: true });
    expect(press("ArrowDown").defaultPrevented).toBe(false);
    press("Enter");
    expect(highlighted()).toEqual(["a"]);
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("reading a message whole", () => {
  it("opens one longer than its row with → and closes it with ←", () => {
    show({ items: abc, long: ["a"] });
    expect(press("ArrowRight").defaultPrevented).toBe(true);
    expect(opened()).toEqual(["a"]);
    expect(press("ArrowLeft").defaultPrevented).toBe(true);
    expect(opened()).toEqual([]);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("leaves → to the search field in the middle of its words, and in a short message", () => {
    show({ items: abc, long: ["a"] });
    field().value = "fix";
    field().setSelectionRange(1, 1);
    expect(press("ArrowRight").defaultPrevented).toBe(false);
    field().setSelectionRange(3, 3);
    press("ArrowDown");
    expect(press("ArrowRight").defaultPrevented).toBe(false);
    expect(opened()).toEqual([]);
  });

  it("closes once another message is highlighted", () => {
    show({ items: abc, long: ["a", "b"] });
    press("ArrowRight");
    press("ArrowDown");
    expect(opened()).toEqual([]);
    press("ArrowUp");
    expect(opened()).toEqual([]);
  });
});

describe("copying and showing the tab", () => {
  const primary = isMac ? { metaKey: true } : { ctrlKey: true };

  it("copies the highlighted message while nothing is selected in the search", () => {
    show({ items: abc });
    press("ArrowDown");
    expect(press("c", primary).defaultPrevented).toBe(true);
    expect(onCopy.mock.calls).toEqual([[abc[1]]]);
    field().value = "fix";
    field().setSelectionRange(0, 3);
    expect(press("c", primary).defaultPrevented).toBe(false);
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it("shows the tab the highlighted message was sent in, while that is open", () => {
    show({ items: abc });
    press("Enter", primary);
    expect(onShowTab.mock.calls).toEqual([[abc[0]]]);
    show({ items: abc, tab: false });
    expect(press("Enter", primary).defaultPrevented).toBe(false);
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("the highlight", () => {
  it("is one for the mouse and the keys", () => {
    show({ items: abc });
    pointAt("a", 1);
    pointAt("c", 2);
    expect(highlighted()).toEqual(["c"]);
    press("ArrowUp");
    expect(highlighted()).toEqual(["b"]);
  });

  it("isn't taken by a row that slides under a resting pointer", () => {
    show({ items: abc });
    pointAt("a", 1);
    pointAt("b", 2);
    press("ArrowDown");
    pointAt("a", 2);
    expect(highlighted()).toEqual(["c"]);
    pointAt("a", 3);
    expect(highlighted()).toEqual(["a"]);
  });

  it("stays on its message as others arrive, and on its place once it's deleted", () => {
    show({ items: abc });
    press("ArrowDown");
    show({ items: [message("new"), ...abc] });
    expect(highlighted()).toEqual(["b"]);
    show({ items: [abc[0], abc[2]] });
    expect(highlighted()).toEqual(["c"]);
  });

  it("goes back to the top in another list", () => {
    show({ items: abc });
    press("ArrowDown");
    show({ items: abc, list: "drafts" });
    expect(highlighted()).toEqual(["a"]);
  });
});
