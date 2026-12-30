// @vitest-environment happy-dom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PIN_HEIGHT } from "../../conversation/pinnedPrompt";
import type { LeftPlace } from "../../conversation/leftPlace";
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
import { KeptFolds } from "./keptFolds";
import type { ChatPins } from "./useChatPins";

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

const onMoved = vi.fn();

function draw(props: { all?: boolean; rows?: ConversationRow[]; pins?: ChatPins; left?: LeftPlace; newRow?: string } = {}) {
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
      pins={props.pins}
      left={props.left}
      newRow={props.newRow}
      onMoved={onMoved}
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
  onMoved.mockClear();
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

describe("the prompt line", () => {
  const prompt = (i: number): ConversationRow => ({
    kind: "item",
    id: `p${i}`,
    item: { id: `p${i}`, kind: "prompt", text: `Prompt ${i}` },
  });
  const turns = rows.map((row, i) => (i % 50 === 0 ? prompt(i) : row));
  const said = () => scroller.querySelector('button[title="Back to this prompt"]')?.textContent;
  const step = (label: string) => scroller.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const pins = (n: number) => ({ placed: rows.slice(1, n + 1).map((row) => ({ pin: { id: row.id, label: row.id }, row: row.id })), finding: null }) as unknown as ChatPins;

  it("steps to the prompts around the reader and stays under the pointer", async () => {
    await act(async () => draw({ rows: turns }));
    await moved(() => place.current!.toRow("a110"));
    expect(said()).toBe("Prompt 100");
    for (const id of ["p100", "p50"]) {
      await moved(() => step("Previous prompt")!.click());
      expect(shownAt(id) - scroller.scrollTop).toBe(12 + PIN_HEIGHT);
      expect(said()).toBe(`Prompt ${id.slice(1)}`);
    }
    await moved(() => step("Next prompt")!.click());
    expect(said()).toBe("Prompt 100");
    expect(onMoved).toHaveBeenCalledTimes(3);
  });

  it("has no next prompt after the last one, nor buttons with a single one", async () => {
    await act(async () => draw({ rows: turns }));
    await moved(() => place.current!.toRow("a160"));
    expect(step("Next prompt")!.disabled).toBe(true);
    expect(place.current!.toPrompt(1)).toBe(false);
    await act(async () => draw({ rows: [prompt(0), ...rows.slice(1)] }));
    expect(said()).toBe("Prompt 0");
    expect(step("Next prompt")).toBeNull();
  });

  it("holds the pins from the chat's start, and leaves the reader's place as they come and go", async () => {
    await act(async () => draw({ rows: turns }));
    await scrollTo(0);
    expect(scroller.querySelector("[data-prompt-line]")).toBeNull();
    await scrollTo(110 * ROW);
    await act(async () => draw({ rows: turns, pins: pins(2) }));
    expect(scroller.scrollTop).toBe(110 * ROW + PIN_HEIGHT);
    expect(scroller.querySelector('[title="Pinned messages"]')?.textContent).toBe("2 pins");
    await scrollTo(0);
    expect(said()).toBe("Prompt 0");
    await scrollTo(500);
    await act(async () => draw({ rows: turns, pins: pins(0) }));
    expect(scroller.scrollTop).toBe(500 - PIN_HEIGHT);
  });
});

it("goes to the end through rows it hasn't drawn", async () => {
  await moved(() => place.current!.toEnd());
  expect(drawn()).toContain("a199");
  expect(scroller.scrollTop + 400).toBe(shownAt("a199") + ROW);
});

describe("earlier entries that fold the turn the reader is on", () => {
  const step = (id: string): ConversationRow => ({
    kind: "steps",
    id: `steps:${id}`,
    steps: [{ kind: "tool", id, item: { id, kind: "tool", what: "run", verb: "Ran", state: "done" } }],
  });
  const earlier = rows.map((row) => ({ ...row, id: `e${row.id}` }));
  const steps = Array.from({ length: 30 }, (_, i) => step(`s${i}`));
  const folded: ConversationRow = { kind: "work", id: "work:p", work: { rows: steps } as never };
  const prepended = [...earlier, folded, ...rows];
  const on = (id: string) => shownAt(id) - scroller.scrollTop;

  it("keeps the next row that stayed where it was", async () => {
    await act(async () => draw({ rows: [...steps, ...rows] }));
    await moved(() => place.current!.toRow("steps:s27"));
    scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: 10 }));
    await scrollTo(shownAt("steps:s27") + 10);
    expect(on("a0")).toBe(3 * ROW - 10);
    await moved(() => draw({ rows: prepended }));
    expect(on("a0")).toBe(3 * ROW - 10);
  });

  it("goes to the turn's work when all of the screen folded into it", async () => {
    await act(async () => draw({ rows: [...steps, ...rows] }));
    await scrollTo(shownAt("steps:s4") + 10);
    await moved(() => draw({ rows: prepended }));
    expect(on("work:p")).toBe(0);
  });
});

it("brings an entry in a row that just grew to the top", async () => {
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const row = this.closest<HTMLElement>("[data-row]");
    const inside = this.hasAttribute("data-entry") ? 120 : 0;
    return DOMRect.fromRect({ y: row ? parseFloat(row.style.top) + inside - scroller.scrollTop : 0, height: ROW });
  });
  await moved(() => place.current!.toRow("a60"));
  scroller.querySelector('[data-row="a60"] p')!.setAttribute("data-entry", "inner");
  const grown = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.row === "a60" ? 300 : this.dataset.row === undefined ? 0 : ROW;
  });
  await moved(() => expect(place.current!.toEntry("inner")).toBe(true));
  expect(scroller.scrollTop).toBe(shownAt("a60") + 120 - 12 - PIN_HEIGHT);
  expect(shownAt("a61")).toBe(shownAt("a60") + 300);
  expect(place.current!.toEntry("nope")).toBe(false);
  rect.mockRestore();
  grown.mockRestore();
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

describe("a chat opened again", () => {
  let rect: { mockRestore(): void };
  beforeEach(() => {
    rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const at = this instanceof HTMLElement && this.dataset.row !== undefined ? (parseFloat(this.style.top) || 0) - scroller.scrollTop : 0;
      return DOMRect.fromRect({ x: 0, y: at, width: 600, height: this === scroller ? 400 : ROW });
    });
  });
  afterEach(() => rect.mockRestore());

  const left = (row: string, top: number, entry = row, heights: [string, number][] = []): LeftPlace => ({
    sessionId: "s",
    row,
    entry,
    top,
    heights: new Map(heights),
    view: "normal",
    folds: new KeptFolds(),
  });
  const reopen = async (props: Parameters<typeof draw>[0]) => {
    act(() => root.unmount());
    root = createRoot(scroller);
    await act(async () => draw(props));
    await moved(() => {});
  };
  const on = (id: string) => shownAt(id) - scroller.scrollTop;

  it("says which row the reader was on", async () => {
    await moved(() => place.current!.toRow("a100"));
    await scrollTo(shownAt("a100") + 15);
    expect(place.current!.leaving()).toMatchObject({ row: "a100", entry: "a100", top: -15 });
  });

  it("is on a row that starts with no entry of its own too", async () => {
    const day: ConversationRow = { kind: "day", id: "day:1" } as never;
    const withDay = [...rows.slice(0, 100), day, ...rows.slice(100)];
    await reopen({ rows: withDay, left: left("day:1", -15, "a99") });
    expect(on("day:1")).toBe(-15);
    expect(place.current!.leaving()).toMatchObject({ row: "day:1", entry: "a99", top: -15 });
  });

  it("is as far into a tall row, or at its top once that has folded", async () => {
    let tall = 300;
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.dataset.row === "a100" ? tall : this.dataset.row === undefined ? 0 : ROW;
    });
    await reopen({ left: left("a100", -250, "a100", [["a100", 300]]) });
    expect(on("a100")).toBe(-250);
    tall = ROW;
    await reopen({ left: left("a100", -250, "a100", [["a100", 300]]) });
    expect(on("a100")).toBe(12 + PIN_HEIGHT);
    height.mockRestore();
  });

  it("is where they left it, whatever came in since", async () => {
    await reopen({ left: left("a100", -15), newRow: "a190" });
    expect(on("a100")).toBe(-15);
  });

  it("goes straight there, without a look at the top on the way", async () => {
    const went = vi.spyOn(Element.prototype, "scrollTop", "set");
    await reopen({ left: left("a100", -15) });
    const tops = went.mock.calls.map(([top]) => top);
    went.mockRestore();
    expect(Math.min(...tops)).toBeGreaterThan(90 * ROW);
  });

  it("opens on the turn that has since folded what they were reading", async () => {
    const work: ConversationRow = { kind: "work", id: "work:p", work: { rows: rows.slice(20, 60) } as never };
    await reopen({ rows: [...rows.slice(0, 20), work, ...rows.slice(60)], left: left("a40", -15) });
    expect(on("work:p")).toBe(12 + PIN_HEIGHT);
  });

  it("opens as any other when what they were reading is gone", async () => {
    await reopen({ left: left("gone", -15), newRow: "a150" });
    expect(on("a150")).toBe(12 + PIN_HEIGHT);
    await reopen({ left: left("gone", -15) });
    expect(scroller.scrollTop + 400).toBe(shownAt("a199") + ROW);
  });
});
