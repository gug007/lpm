// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({ file: vi.fn(async () => {}), wait: vi.fn(async () => {}), remove: vi.fn(async () => {}) }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../todoBatch", () => ({ fileUnder: calls.file, waitForDay: calls.wait }));
vi.mock("../../todoDelete", () => ({ deleteTodos: calls.remove }));
vi.mock("../../todoRun", () => ({ runTodosApart: vi.fn(), setTodoStatus: vi.fn() }));

import type { Todo } from "../../todos";
import { TodoPickBar } from "./TodoPickBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onClear = vi.fn();

const todo = (id: string, more: Partial<Todo> = {}) =>
  ({ id, project: "web", text: id, status: "todo", nextOn: "", cameUp: "", ...more }) as Todo;
const show = (picked: Todo[]) =>
  act(() =>
    root.render(
      <TodoPickBar
        picked={picked}
        agent="claude"
        projects={[{ name: "web", label: "web" }, { name: "docs", label: "Docs site" }]}
        projectLabel={(n) => ({ "": "Inbox", docs: "Docs site" })[n] ?? n}
        onClear={onClear}
      />,
    ),
  );
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label) || b.getAttribute("aria-label") === label)!;
const press = (label: string) => act(() => button(label).click());

beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("the bar over picked to-dos", () => {
  it("files, puts off and deletes everything picked", () => {
    const picked = [todo("a"), todo("b", { status: "review" })];
    show(picked);
    press("Project");
    press("Docs site");
    expect(calls.file).toHaveBeenCalledWith(picked, "docs", "Docs site");
    press("Next on");
    press("Any day");
    expect(calls.wait).toHaveBeenCalledWith([picked[0]], "");
    press("Delete");
    expect(calls.remove).toHaveBeenCalledWith(picked);
    expect(onClear).toHaveBeenCalledTimes(3);
  });

  it("greys Next on when nothing picked is still to do", () => {
    show([todo("a", { status: "done" }), todo("b", { status: "review" })]);
    expect(button("Next on").disabled).toBe(true);
    expect(button("Project").disabled).toBe(false);
  });

  it("names how many run in duplicates", () => {
    show([todo("a"), todo("b")]);
    expect(button("Run 2 in duplicates").disabled).toBe(false);
  });
});
