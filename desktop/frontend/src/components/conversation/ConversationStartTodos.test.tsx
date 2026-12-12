// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTodos } from "../../store/todoList";
import type { Todo } from "../../todos";
import { ConversationStartTodos } from "./ConversationStartTodos";

const run = vi.hoisted(() => vi.fn());
vi.mock("../../todoRun", () => ({ runTodoInTab: run }));

const todo = (id: string, project: string, text: string, rank: number, extra: Partial<Todo> = {}): Todo => ({
  id, project, text, status: "todo", agent: "", tab: "", createdAt: 0, updatedAt: 0, runAt: 0, doneAt: 0, rank,
  nextOn: "", cameUp: "", ...extra,
} as Todo);

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  run.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const send = () => true;
const show = () =>
  act(() => root.render(<ConversationStartTodos projectName="shop" terminalId="t" agent="claude" send={send} />));

describe("ConversationStartTodos", () => {
  it("offers the project's next to-dos by their first line, and runs one here", () => {
    useTodos.setState({
      items: [
        todo("a", "shop", "Fix the cart total\nIt rounds twice.", 2),
        todo("b", "shop", "Add a dark theme", 1),
        todo("c", "blog", "Not this project", 0),
        todo("d", "shop", "Already going", 0, { status: "running" }),
        todo("e", "shop", "Third", 3),
        todo("f", "shop", "Past the first three", 4),
      ],
    });
    show();
    const chips = [...container.querySelectorAll("button")];
    expect(chips.map((b) => b.textContent)).toEqual(["Add a dark theme", "Fix the cart total", "Third"]);
    act(() => chips[1].click());
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), "shop", "t", "claude", send);
  });

  it("shows nothing when the project has no to-dos waiting", () => {
    useTodos.setState({ items: [todo("c", "blog", "Not this project", 0)] });
    show();
    expect(container.textContent).toBe("");
  });
});
