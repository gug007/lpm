// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PIN_HEIGHT } from "../../conversation/pinnedPrompt";
import type { ConversationRow } from "../../conversation/rows";
import { useTTSStore } from "../../store/tts";
import { fakeLayout } from "./fakeLayout";

vi.mock("../../store/tts", async () => {
  const { create } = await import("zustand");
  return { useTTSStore: create<{ status: string; source: string | null }>(() => ({ status: "idle", source: null })) };
});
vi.mock("./ConversationRowView", () => ({
  ConversationRowView: ({ row }: { row: ConversationRow }) => <p>{row.id}</p>,
}));

import { ConversationRows, type ConversationRowsPlace } from "./ConversationRows";

const ROW = 40;
const rows: ConversationRow[] = Array.from({ length: 200 }, (_, i) => ({
  kind: "item",
  id: `a${i}`,
  item: { id: `a${i}`, kind: "text", text: `Answer ${i}.` },
}));

let unlay: () => void;
beforeAll(() => (unlay = fakeLayout({ viewport: 400, row: ROW })));
afterAll(() => unlay());

let scroller: HTMLDivElement;
let root: Root;
const place = createRef<ConversationRowsPlace | null>() as { current: ConversationRowsPlace | null };

function draw(props: { all?: boolean; rows?: ConversationRow[] } = {}) {
  root.render(
    <ConversationRows
      scroller={{ current: scroller }}
      rows={props.rows ?? rows}
      zoom={1}
      all={props.all ?? false}
      header={null}
      footer={null}
      earlier={null}
      place={place}
      onResize={() => {}}
    />,
  );
}

const drawn = () => [...scroller.querySelectorAll<HTMLElement>("[data-row]")].map((row) => row.dataset.row);

const shownAt = (id: string) => parseFloat(scroller.querySelector<HTMLElement>(`[data-row="${id}"]`)!.style.top);

async function scrollTo(top: number) {
  await act(async () => {
    scroller.scrollTop = top;
    scroller.dispatchEvent(new Event("scroll"));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

// The list goes on correcting where it put the reader for a few frames; each
// write is heard of as a browser tells of it, which happy-dom doesn't.
async function moved(move: () => void) {
  await act(async () => {
    move();
    for (let frame = 0; frame < 6; frame++) {
      scroller.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  });
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  useTTSStore.setState({ status: "idle", source: null });
  scroller = document.createElement("div");
  document.body.appendChild(scroller);
  root = createRoot(scroller);
  await act(async () => draw());
});

afterEach(() => {
  act(() => root.unmount());
  scroller.remove();
  document.getSelection()?.removeAllRanges();
});

it("draws only the rows near the screen, in order", async () => {
  const shown = drawn();
  expect(shown[0]).toBe("a0");
  expect(shown.length).toBeGreaterThan(400 / ROW);
  expect(shown.length).toBeLessThan(40);
  await scrollTo(4000);
  expect(drawn()).not.toContain("a0");
  const near = drawn().map((id) => shownAt(id!));
  expect(Math.min(...near)).toBeLessThan(4000);
  expect(Math.max(...near)).toBeGreaterThan(4000 + 400);
  expect(drawn()).toEqual([...drawn()].sort((a, b) => Number(a!.slice(1)) - Number(b!.slice(1))));
});

it("draws every row while find looks through them", async () => {
  await act(async () => draw({ all: true }));
  expect(drawn()).toHaveLength(rows.length);
});

it("keeps the answer being read aloud drawn after it scrolls away", async () => {
  act(() => useTTSStore.setState({ status: "playing", source: "Answer 2." }));
  await scrollTo(150 * ROW);
  expect(drawn()).toContain("a2");
  expect(drawn()).not.toContain("a3");
  act(() => useTTSStore.setState({ status: "idle", source: null }));
  expect(drawn()).not.toContain("a2");
});

it("keeps what's selected drawn after it scrolls away, so it can still be copied", async () => {
  const from = scroller.querySelector('[data-row="a1"] p')!.firstChild!;
  const to = scroller.querySelector('[data-row="a3"] p')!.firstChild!;
  await act(async () => {
    document.getSelection()!.setBaseAndExtent(from, 0, to, 2);
    document.dispatchEvent(new Event("selectionchange"));
  });
  await scrollTo(150 * ROW);
  expect(drawn()).toEqual(expect.arrayContaining(["a1", "a2", "a3"]));
  expect(drawn()).not.toContain("a4");
});

it("brings a row it hasn't drawn to the top, with room above it for the pinned prompt", async () => {
  expect(drawn()).not.toContain("a150");
  await moved(() => expect(place.current!.toRow("a150")).toBe(true));
  expect(shownAt("a150") - scroller.scrollTop).toBe(12 + PIN_HEIGHT);
  expect(place.current!.toRow("nope")).toBe(false);
});

it("pins a prompt once it's behind the bar, while the same rows stay drawn", async () => {
  const prompt: ConversationRow = { kind: "item", id: "p0", item: { id: "p0", kind: "prompt", text: "Fix the build" } };
  await act(async () => draw({ rows: [prompt, ...rows.slice(1)] }));
  const pinned = () => scroller.querySelector('button[title="Back to this prompt"]');
  await scrollTo(5);
  expect(pinned()).toBeNull();
  await scrollTo(ROW - PIN_HEIGHT + 1);
  expect(pinned()?.textContent).toContain("Fix the build");
});

it("goes to the end through rows it hasn't drawn", async () => {
  await moved(() => place.current!.toEnd());
  expect(drawn()).toContain("a199");
  expect(scroller.scrollTop + 400).toBe(shownAt("a199") + ROW);
});

describe("holding the reader's row while find reshapes the rows", () => {
  // Each row sits on the screen where its `top` is, less how far it's scrolled.
  let rect: { mockRestore(): void };
  beforeEach(() => {
    rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const at = this instanceof HTMLElement && this.dataset.row !== undefined ? parseFloat(this.style.top) - scroller.scrollTop : 0;
      const height = this === scroller ? 400 : ROW;
      return DOMRect.fromRect({ x: 0, y: at, width: 600, height });
    });
  });
  afterEach(() => rect.mockRestore());

  // Rows above coming out taller push the reader's row down by `by`.
  const reflowed = (by: number) =>
    act(async () => {
      scroller.scrollTop += by;
      draw();
    });

  it("puts the row back where it was on the screen", async () => {
    await scrollTo(100 * ROW + 15);
    place.current!.hold();
    await reflowed(60);
    expect(scroller.scrollTop).toBe(100 * ROW + 15);
  });

  it("holds the row at the place it's given, until the reader scrolls", async () => {
    await scrollTo(100 * ROW + 15);
    place.current!.hold(200);
    await reflowed(-30);
    expect(scroller.scrollTop).toBe(100 * ROW + 15);
    scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: 100 }));
    await reflowed(60);
    expect(scroller.scrollTop).toBe(100 * ROW + 75);
  });

  it("leaves the end to stay the end", async () => {
    await moved(() => place.current!.toEnd());
    const end = scroller.scrollTop;
    place.current!.hold();
    await reflowed(-50);
    expect(scroller.scrollTop).toBe(end - 50);
  });
});
