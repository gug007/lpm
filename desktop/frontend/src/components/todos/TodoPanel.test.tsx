// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../store/todos", () => ({ updateTodo: vi.fn(async () => ({})) }));
vi.mock("../../todoDelete", () => ({ deleteTodo: vi.fn() }));
vi.mock("../InputComposer", () => ({ InputComposer: () => null }));
vi.mock("./TodoResultCard", () => ({ TodoResultCard: () => null }));
vi.mock("./TodoTabPicker", () => ({ TodoTabPicker: () => null }));
vi.mock("../../hooks/useAgentModelCatalog", () => ({ useAgentModelCatalog: () => {} }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] as unknown[] })) };
});
const run = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../../todoRun", async (original) => ({ ...(await original<typeof import("../../todoRun")>()), runTodoIn: run }));

import type { Todo } from "../../todos";
import { AI_CLI_OPTIONS } from "../../types";
import { TodoPanel } from "./TodoPanel";

const todo = (over: Partial<Todo> = {}) =>
  ({ id: "a", project: "shop", text: "Fix the cart", status: "todo", agent: "", tab: "", createdAt: 1, nextOn: "", cameUp: "", ...over }) as Todo;

let host: HTMLDivElement;
let root: Root;
const mount = (over: Partial<Todo> = {}) => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<TodoPanel todo={todo(over)} projects={[]} projectLabel={(n) => n || "Inbox"} onClose={() => {}} />));
};
const unmount = () => {
  act(() => root.unmount());
  host.remove();
};
const button = (text: string, within: ParentNode = host) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent!.startsWith(text))!;
const press = (text: string, within?: ParentNode) => act(() => button(text, within).click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  run.mockClear();
});
afterEach(unmount);

it("says on Run where it will run, and keeps that for the next to-do", () => {
  mount();
  expect(button("Run in").textContent).toBe("Run in shop");
  press("New tab · Options");
  press("Worktree");
  expect(button("Run in").textContent).toBe("Run in a new worktree");
  press("Duplicate");
  unmount();

  mount();
  press("Run in a duplicate of shop");
  expect(run).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }), "claude", "copy");
  unmount();

  mount({ project: "" });
  expect(button("Pick a project to run it").disabled).toBe(true);
});

it("shows the model it starts on, and keeps the one picked", () => {
  mount();
  const model = () => host.querySelector<HTMLButtonElement>('[aria-label^="Claude Code model and level"]')!;
  expect(model().textContent).toBe("Default model");
  act(() => model().click());
  const [, picked] = AI_CLI_OPTIONS[0]!.models!;
  press(picked!.label, document.querySelector('[role="dialog"]')!);
  expect(model().textContent).toBe(picked!.label);
  unmount();

  mount();
  expect(model().textContent).toBe(picked!.label);
});
