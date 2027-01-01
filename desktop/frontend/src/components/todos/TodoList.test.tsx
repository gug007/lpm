// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
const update = vi.hoisted(() => vi.fn(async () => ({})));
const move = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../store/todos", () => ({ updateTodo: update, moveTodo: move }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] as unknown[] })) };
});

import { useAppStore } from "../../store/app";
import { ALL_TODOS, type Todo } from "../../todos";
import { TodoList } from "./TodoList";

const todo = (over: Partial<Todo>) =>
  ({
    id: "1",
    project: "shop",
    text: "Fix the cart",
    status: "todo",
    agent: "claude",
    tab: "",
    createdAt: 1,
    updatedAt: 1,
    runAt: 1,
    doneAt: 0,
    rank: 0,
    nextOn: "",
    cameUp: "",
    ...over,
  }) as Todo;

const TODOS = [
  todo({ id: "review", status: "review" }),
  todo({ id: "a", status: "running", tab: "shop|t-1" }),
  todo({ id: "b", status: "running", tab: "shop|t-2" }),
];

const PROJECTS = [
  { name: "shop", label: "shop" },
  { name: "blog", label: "blog" },
];

const says = (states: Record<string, string>) =>
  useAppStore.setState({
    projects: [{ name: "shop", statusEntries: Object.entries(states).map(([paneID, value]) => ({ key: `claude_${paneID}`, value, paneID })) }],
  } as never);

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  says({ "t-1": "Running", "t-2": "Running" });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (todos = TODOS, searching = false) =>
  act(() =>
    root.render(
      <TodoList
        todos={todos}
        scope={ALL_TODOS}
        showProjects={false}
        projects={PROJECTS}
        projectLabel={(n) => n || "Inbox"}
        onOpen={() => {}}
        searching={searching}
        empty="No to-dos"
      />,
    ),
  );
const sections = () =>
  [...host.querySelectorAll("section")].map((s) => [
    s.getAttribute("aria-label"),
    [...s.querySelectorAll<HTMLElement>("[data-todo-id]")].map((r) => r.dataset.todoId),
  ]);
const title = (id: string) => host.querySelector<HTMLElement>(`[data-todo-id="${id}"] [data-todo-focus]`)!;

describe("the to-do list", () => {
  it("moves one whose agent asks to the top, and back to Running once it's answered", () => {
    show();
    expect(sections()).toEqual([
      ["Needs your review", ["review"]],
      ["Running", ["a", "b"]],
    ]);
    act(() => says({ "t-1": "Waiting", "t-2": "Running" }));
    expect(sections()).toEqual([
      ["Needs your answer", ["a"]],
      ["Needs your review", ["review"]],
      ["Running", ["b"]],
    ]);
    act(() => says({ "t-1": "Running", "t-2": "Running" }));
    expect(sections()[0][0]).toBe("Needs your review");
  });

  it("keeps the keyboard on a to-do that moves", () => {
    show();
    act(() => title("a").focus());
    act(() => says({ "t-1": "Waiting", "t-2": "Running" }));
    expect(document.activeElement).toBe(title("a"));
  });

  it("leaves the keyboard alone when it wasn't on a row", () => {
    show();
    act(() => title("a").focus());
    act(() => title("a").blur());
    act(() => says({ "t-1": "Waiting", "t-2": "Running" }));
    expect(document.activeElement).toBe(document.body);
  });

  it("picks an Inbox to-do's project on its row, which then offers Run", () => {
    show([todo({ id: "i", project: "" })]);
    const row = () => host.querySelector<HTMLElement>('[data-todo-id="i"]')!;
    const pick = row().querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')!;
    expect(pick.textContent).toBe("Pick a project");
    expect(row().textContent).not.toContain("Run with");
    act(() => pick.click());
    const options = [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(options.map((o) => [o.textContent, o.getAttribute("aria-selected")])).toEqual([
      ["shop", "false"],
      ["blog", "false"],
    ]);
    act(() => options[1].click());
    expect(update).toHaveBeenCalledWith("i", { project: "blog" });

    show([todo({ id: "i", project: "blog" })]);
    expect(row().textContent).toContain("Run with Claude");
    expect(row().querySelector('[aria-haspopup="listbox"]')).toBeNull();
  });

  const menu = () => document.querySelector<HTMLElement>("[data-context-menu]");
  const rows = (of: ParentNode | null) => [...(of?.querySelectorAll("button") ?? [])].map((b) => b.textContent);
  const openMenu = (id: string) =>
    act(() => {
      title(id).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }));
    });
  const press = (label: string) =>
    act(() => [...menu()!.querySelectorAll("button")].find((b) => b.textContent!.startsWith(label))!.click());

  it("opens a menu on a row, with what can be done with the to-do", () => {
    show([todo({ id: "a" }), todo({ id: "b", rank: 1 }), todo({ id: "i", rank: 2, project: "" }), TODOS[1]]);
    openMenu("a");
    expect(rows(menu())).not.toContain("Move to the top");
    openMenu("b");
    expect(rows(menu())).toEqual(
      expect.arrayContaining(["Run in a duplicate", "Move to the top", "Next on", "Project", "Copy text"]),
    );
    press("Move to the top");
    expect(move).toHaveBeenCalledWith("b", { before: "a" });
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(title("b"));

    openMenu("i");
    expect(rows(menu()).some((r) => r!.startsWith("Run"))).toBe(false);
    press("Project");
    press("blog");
    expect(update).toHaveBeenLastCalledWith("i", { project: "blog" });
  });

  it("offers a running to-do's tab in place of Run, and a day to a waiting one", () => {
    show([todo({ id: "b" }), TODOS[1]]);
    openMenu("a");
    expect(rows(menu()).some((r) => r!.startsWith("Run") || r === "Next on")).toBe(false);
    expect(rows(menu())).toContain("Open tab");
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(title("a"));

    openMenu("b");
    press("Next on");
    press("Any day");
    expect(update).toHaveBeenLastCalledWith("b", { nextOn: "" });
  });

  it("opens Done this week while searching, and folds it again after", () => {
    const finished = [todo({ id: "d", status: "done", doneAt: Date.now() })];
    show(finished);
    expect(host.textContent).toContain("No to-dos");
    expect(title("d")).toBeNull();
    show(finished, true);
    expect(host.textContent).not.toContain("No to-dos");
    expect(title("d")).not.toBeNull();
    show([], true);
    expect(host.textContent).toContain("No to-dos");
    show(finished);
    expect(title("d")).toBeNull();
  });

  const DAY = 24 * 60 * 60 * 1000;
  const finished = (id: string, days: number) => todo({ id, status: "done", doneAt: Date.now() - days * DAY - 1000 });
  const tap = (words: string) =>
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(words))!.click());

  it("ends the week's done ones with the way to those from before it", () => {
    show([finished("new", 2), finished("old", 12), finished("older", 20)]);
    expect(sections()).toEqual([["Done this week", []]]);
    tap("Done this week");
    expect(sections()).toEqual([["Done this week", ["new"]]]);
    tap("Show 2 from earlier");
    expect(sections()).toEqual([["Done this week", ["new"]], ["Done earlier", ["old", "older"]]]);
    expect(host.querySelector('[data-todo-id="old"]')?.textContent).toContain("12d");
    tap("Done earlier");
    expect(sections()).toEqual([["Done this week", ["new"]]]);
  });

  it("finds one done weeks ago, and says nothing matches only when nothing does", () => {
    show([finished("old", 12)], true);
    expect(sections()).toEqual([["Done earlier", ["old"]]]);
    expect(host.textContent).not.toContain("No to-dos");
    show([], true);
    expect(host.textContent).toContain("No to-dos");
  });
});
