// @vitest-environment happy-dom
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const mounts: string[] = [];
vi.mock("./BoardCard", () => ({
  BoardCard: ({ card, lane }: { card: { key: string }; lane: string }) => {
    useEffect(() => {
      mounts.push(card.key);
    }, [card.key]);
    return <article data-lane={lane}>{card.key}</article>;
  },
}));

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../../boardTasks", () => ({
  runBoardTodo: vi.fn(async () => {}),
  runBoardTask: vi.fn(async () => {}),
  addBoardTask: vi.fn(async () => {}),
}));
vi.mock("./BoardShip", () => ({
  BoardShip: ({ project, open }: { project: { name: string }; open: boolean }) => (
    <div data-ship={project.name} data-open={open} />
  ),
}));

import type { BoardLane, LaneCards } from "../../boardLanes";
import { addBoardTask, runBoardTask, runBoardTodo } from "../../boardTasks";
import type { BoardUpNext } from "../../hooks/useBoardUpNext";
import type { CardView } from "../../boardCardLayout";
import type { BoardCard as Card } from "../../boardModel";
import { useBoard } from "../../store/board";
import { useBoardTasks } from "../../store/boardTasks";
import type { Todo } from "../../todos";
import { BoardLanes } from "./BoardLanes";

const LANES = ["needs-you", "working", "review", "ship", "done"] as const;
const card = (key: string) =>
  ({ key, project: { name: "api", root: "/p/api" }, agent: { title: key } }) as unknown as Card;
const todo = (id: string, text: string) => ({ id, project: "api", text, status: "todo", tab: "" }) as Todo;
const NOTHING_NEXT: BoardUpNext = {
  next: [],
  later: 0,
  starting: [],
  projects: [
    { name: "api", label: "API" },
    { name: "web", label: "Web" },
  ],
  projectLabel: (name) => ({ api: "API", web: "Web" })[name] ?? name,
  home: "api",
};
const lanesWith = (cards: Partial<Record<BoardLane, Card[]>>): LaneCards[] =>
  LANES.map((lane) => ({ lane, cards: cards[lane] ?? [] }));

// Sizes come in only when a test hands them over, as the browser would after layout.
const observed = new Set<Element>();
class FakeResizeObserver {
  constructor(private readonly report: ResizeObserverCallback) {
    observers.add(this);
  }
  observe(el: Element) {
    observed.add(el);
  }
  unobserve(el: Element) {
    observed.delete(el);
  }
  disconnect() {
    observers.delete(this);
  }
  resize(sizes: Map<Element, number>) {
    const entries = [...sizes]
      .filter(([el]) => observed.has(el))
      .map(([target, blockSize]) => ({ target, borderBoxSize: [{ blockSize, inlineSize: 200 }] }));
    this.report(entries as unknown as ResizeObserverEntry[], this as unknown as ResizeObserver);
  }
}
const observers = new Set<FakeResizeObserver>();

function mount() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (cards: Partial<Record<BoardLane, Card[]>>, upNext: Partial<BoardUpNext> = {}) =>
    act(() =>
      root.render(
        <BoardLanes
          lanes={lanesWith(cards)}
          upNext={{ ...NOTHING_NEXT, ...upNext }}
          labelOf={(p) => p.name}
          view={{} as CardView}
          scroller={host}
        />,
      ),
    );
  return { host, root, show };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  useBoard.setState({ folded: [] });
  useBoardTasks.setState({ composing: false, draft: { text: "", project: null }, starts: {} });
  observed.clear();
  observers.clear();
});

describe("BoardLanes", () => {
  it("keeps a card that moves lane the same card, so its chat doesn't start over", () => {
    const { host, root, show } = mount();
    const one = card("api:1");
    show({ working: [one] });
    show({ "needs-you": [one] });
    show({ review: [one] });
    expect(host.querySelector("article")?.dataset.lane).toBe("review");
    expect(mounts).toEqual(["api:1"]);
    act(() => root.unmount());
  });

  it("stacks each lane by its own cards, so a tall card leaves no gap in the next lane", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const { host, root, show } = mount();
    show({ "needs-you": [card("tall"), card("after-tall")], working: [card("short"), card("after-short")] });
    const box = (key: string) =>
      [...host.querySelectorAll("article")].find((a) => a.textContent === key)!.closest<HTMLElement>("[style]")!;
    const heads = [...host.querySelectorAll("h3")];
    const sizes = new Map<Element, number>([
      ...heads.map((h) => [h, 20] as const),
      ...Array.from(host.querySelectorAll("p"), (p) => [p, 40] as const),
      [box("tall"), 300],
      [box("after-tall"), 100],
      [box("short"), 50],
      [box("after-short"), 100],
    ]);
    act(() => observers.forEach((o) => o.resize(sizes)));
    // The heading, then each card 8 px under the one above it in its own lane.
    expect(box("tall").style.marginTop).toBe("28px");
    expect(box("after-tall").style.marginTop).toBe("336px");
    expect(box("short").style.marginTop).toBe("28px");
    expect(box("after-short").style.marginTop).toBe("86px");

    // A card that moves lane takes its place at the bottom of the new one.
    show({ "needs-you": [card("tall")], working: [card("short"), card("after-short"), card("after-tall")] });
    expect(box("after-tall").style.marginTop).toBe("194px");
    act(() => root.unmount());
  });
});

const button = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label);

describe("folding a lane", () => {
  const columns = (host: HTMLElement) => (host.firstElementChild as HTMLElement).style.gridTemplateColumns;

  it("shrinks it to a strip that still counts its cards, and opens it again", () => {
    const { host, root, show } = mount();
    show({ working: [card("api:1")], review: [card("api:2")] });
    act(() => button(host, "Fold Working")!.click());
    expect([...host.querySelectorAll("article")].map((a) => a.textContent)).toEqual(["api:2"]);
    expect(columns(host).split(" minmax")[2]).toBe("(36px, 0fr)");

    show({ working: [card("api:1"), card("api:2")] });
    expect(button(host, "Open Working, 2 cards")).toBeDefined();

    act(() => button(host, "Open Working, 2 cards")!.click());
    expect(host.querySelectorAll("article")).toHaveLength(2);
    expect(columns(host)).not.toContain("36px");
    act(() => root.unmount());
  });

  it("is offered on every lane but Needs you", () => {
    const { host, root, show } = mount();
    show({ "needs-you": [card("api:1")] });
    const folds = [...host.querySelectorAll("button")]
      .map((b) => b.getAttribute("aria-label") ?? "")
      .filter((label) => label.startsWith("Fold"));
    expect(folds).toEqual(["Fold Up next", "Fold Working", "Fold To review", "Fold To ship", "Fold Done"]);
    act(() => root.unmount());
  });

  it("from the keyboard, leaves the focus on the button that undoes it", () => {
    const { host, root, show } = mount();
    document.body.append(host);
    show({});
    act(() => button(host, "Fold Done")!.click());
    expect(document.activeElement).toBe(button(host, "Open Done, 0 cards"));
    act(() => button(host, "Open Done, 0 cards")!.click());
    expect(document.activeElement).toBe(button(host, "Fold Done"));
    act(() => root.unmount());
    host.remove();
  });
});

describe("Up next", () => {
  const field = (host: HTMLElement) => host.querySelector("textarea")!;
  const write = (host: HTMLElement, text: string) =>
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(host), text);
      field(host).dispatchEvent(new Event("input", { bubbles: true }));
    });
  const press = (host: HTMLElement, key: string, mods: KeyboardEventInit = {}) =>
    act(async () => {
      field(host).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods }));
    });
  const compose = (upNext: Partial<BoardUpNext> = {}) => {
    const mounted = mount();
    document.body.append(mounted.host);
    mounted.show({}, upNext);
    act(() => button(mounted.host, "New task")!.click());
    return mounted;
  };

  it("lists the to-dos and how many more wait", () => {
    const { host, root, show } = mount();
    show({}, { next: [todo("t1", "Add retries\nThree, with backoff")], later: 4 });
    expect(host.textContent).toContain("Up next1");
    expect(host.textContent).toContain("APIAdd retries");
    expect(host.textContent).not.toContain("backoff");
    expect(host.textContent).toContain("4 later in To-dos");
    act(() => root.unmount());
  });

  it("offers both ways on for a new task: add it to the to-dos, or run it", async () => {
    const { host, root } = compose({ next: [todo("t1", "First")] });
    expect(document.activeElement).toBe(field(host));
    const add = button(host, "Add to to-do")!;
    expect(add.disabled).toBe(true);
    write(host, "Show when the trial ends");
    await act(async () => add.click());
    expect(addBoardTask).toHaveBeenCalledWith("api", "Show when the trial ends", "t1");
    expect(runBoardTask).not.toHaveBeenCalled();
    expect(host.querySelector("textarea")).toBeNull();

    act(() => button(host, "New task")!.click());
    expect(field(host).value).toBe("");
    write(host, "Rate-limit the login");
    const run = [...host.querySelectorAll("[role=group] button")].find((b) => b.textContent === "Run it") as HTMLElement;
    await act(async () => run.click());
    expect(runBoardTask).toHaveBeenCalledWith("api", "Rate-limit the login", "claude", "t1");
    act(() => root.unmount());
    host.remove();
  });

  it("adds on Return, runs on ⌘Return, and keeps the text when Esc puts it away", async () => {
    const { host, root } = compose();
    write(host, "Draft");
    await press(host, "Escape");
    expect(host.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(button(host, "New task"));
    act(() => button(host, "New task")!.click());
    expect(field(host).value).toBe("Draft");
    expect(field(host).selectionStart).toBe("Draft".length);
    await press(host, "Enter", { shiftKey: true });
    await press(host, "Enter", { isComposing: true });
    expect(addBoardTask).not.toHaveBeenCalled();
    await press(host, "Enter", { metaKey: true, ctrlKey: true });
    expect(runBoardTask).toHaveBeenCalledTimes(1);
    act(() => button(host, "New task")!.click());
    write(host, "Another");
    await press(host, "Enter");
    expect(addBoardTask).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
    host.remove();
  });

  it("keeps the task and its box when it can't be saved", async () => {
    vi.mocked(addBoardTask).mockRejectedValueOnce(new Error("disk full"));
    const { host, root } = compose();
    write(host, "Keep me");
    await press(host, "Enter");
    expect(field(host).value).toBe("Keep me");
    expect(button(host, "Add to to-do")!.disabled).toBe(false);
    act(() => root.unmount());
    host.remove();
  });

  it("waits for a project when the board was opened from none", () => {
    const { host, root } = compose({ home: "" });
    write(host, "Anything");
    expect(button(host, "Add to to-do")!.disabled).toBe(true);
    act(() => root.unmount());
    host.remove();
  });

  it("runs a to-do from its card", () => {
    const { host, root, show } = mount();
    const one = todo("t1", "Add retries");
    show({}, { next: [one] });
    act(() => button(host, "Run it")!.click());
    expect(vi.mocked(runBoardTodo).mock.calls[0].slice(0, 2)).toEqual([one, "claude"]);
    act(() => root.unmount());
  });

  it("shows a started task in Working, counted, until its agent has a card", () => {
    const { host, root, show } = mount();
    useBoardTasks.setState({ starts: { t1: { agent: "codex", place: "worktree" } } });
    const one = todo("t1", "Add retries");
    show({ working: [card("api:1")] }, { starting: [one] });
    expect(host.textContent).toContain("Working2");
    expect(host.textContent).toContain("Making a worktree of API…");
    show({ working: [card("api:1")] }, { starting: [{ ...one, status: "running" }] });
    expect(host.textContent).toContain("Starting Codex…");
    act(() => root.unmount());
  });
});

describe("dragging across the board", () => {
  const X: Record<string, number> = { "up-next": 0, "needs-you": 200, working: 400, review: 600, ship: 800, done: 1000 };
  const COLUMNS = Object.keys(X);

  // Every lane 190 px wide and 200 apart, on a board 600 px tall.
  function layOut() {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const at = (this as HTMLElement).closest<HTMLElement>("[style*='grid-column']")?.style.gridColumn;
      const lane = COLUMNS[Number.parseInt(at ?? "", 10) - 1];
      return lane ? new DOMRect(X[lane], 10, 190, 100) : new DOMRect(0, 0, 1200, 600);
    });
  }
  const pointer = (type: string, target: EventTarget, x: number, y: number) =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, isPrimary: true, button: 0, clientX: x, clientY: y }),
      );
      await new Promise((r) => setTimeout(r, 20));
    });
  async function carry(from: Element, x: number, y: number) {
    await pointer("pointerdown", from, 50, 50);
    await pointer("pointermove", document, 70, 60);
    await pointer("pointermove", document, x - 5, y);
    await pointer("pointermove", document, x, y);
  }
  async function board(cards: Partial<Record<BoardLane, Card[]>>, next: Todo[] = []) {
    const mounted = mount();
    document.body.append(mounted.host);
    layOut();
    mounted.show(cards, { next });
    return mounted;
  }
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("runs a to-do dropped on Working, at any height", async () => {
    const one = todo("t1", "Add retries");
    const { host, root } = await board({}, [one]);
    await carry(button(host, "Add retries")!, 450, 500);
    expect(host.textContent).toContain("Drop to run it in its own copy");
    await pointer("pointerup", document, 450, 500);
    expect(runBoardTodo).toHaveBeenCalledWith(one, "claude");
    expect(host.textContent).not.toContain("Drop to run it");
    act(() => root.unmount());
  });

  it("does nothing with a to-do let go anywhere else, or put back with Esc", async () => {
    const { host, root } = await board({}, [todo("t1", "Add retries")]);
    for (const [x, y] of [[250, 60], [650, 60], [450, 700]]) {
      await carry(button(host, "Add retries")!, x, y);
      await pointer("pointerup", document, x, y);
    }
    await carry(button(host, "Add retries")!, 450, 60);
    const esc = new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true });
    await act(async () => {
      document.body.dispatchEvent(esc);
    });
    // Handled, so the board's own Esc doesn't leave it.
    expect(esc.defaultPrevented).toBe(true);
    await pointer("pointerup", document, 450, 60);
    expect(runBoardTodo).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("ships a reviewed card dropped on To ship, and moves no other card", async () => {
    const { host, root } = await board({ review: [card("api:1")], working: [card("api:2")] });
    const article = (key: string) => [...host.querySelectorAll("article")].find((a) => a.textContent === key)!;
    await carry(article("api:2"), 850, 60);
    expect(host.querySelector("[data-ship]")).toBeNull();
    await pointer("pointerup", document, 850, 60);

    await carry(article("api:1"), 850, 60);
    expect(host.textContent).toContain("Drop to commit");
    expect(host.querySelector<HTMLElement>("[data-ship]")?.dataset.open).toBe("false");
    await pointer("pointerup", document, 850, 60);
    expect(host.querySelector<HTMLElement>("[data-ship=api]")?.dataset.open).toBe("true");
    act(() => root.unmount());
  });

  it("takes a drop on Working while it's folded", async () => {
    useBoard.setState({ folded: ["working"] });
    const { host, root } = await board({}, [todo("t1", "Add retries")]);
    await carry(button(host, "Add retries")!, 450, 60);
    await pointer("pointerup", document, 450, 60);
    expect(runBoardTodo).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });
});
