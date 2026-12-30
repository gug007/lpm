// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const again = vi.hoisted(() => vi.fn());
vi.mock("../../todoRun", () => ({ runTodoAgain: again }));
vi.mock("../../todoChat", () => ({ openTodoChat: () => {} }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [{ name: "shop" }] })) };
});

import { useTerminalTitles } from "../../store/terminalTitles";
import type { Todo } from "../../todos";
import { TodoRowRan } from "./TodoRowRan";

const todo = { id: "1", status: "review", ended: "stopped", agent: "claude", tab: "shop|t-1", session: "" } as Todo;
const tabs = (...ids: string[]) =>
  useTerminalTitles.setState({ byProject: { shop: Object.fromEntries(ids.map((id) => [id, "Claude"])) } });

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));
const show = (t: Todo) => act(() => root.render(<TodoRowRan todo={t} />));

it("opens the tab while it's there, and runs the to-do again once it's closed", () => {
  tabs("t-1");
  show(todo);
  expect(host.textContent).toBe("Open tab");
  act(() => tabs("t-2"));
  expect(host.textContent).toBe("Run again");
  act(() => host.querySelector("button")!.click());
  expect(again).toHaveBeenCalledWith(todo);
});

it("offers no second run of one that is still going", () => {
  tabs("t-2");
  show({ ...todo, status: "running" });
  expect(host.textContent).toBe("");
});
