// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComposerValue } from "../InputComposer";

const mocks = vi.hoisted(() => ({
  add: vi.fn(async (..._args: unknown[]) => {}),
  change: null as null | ((value: ComposerValue) => void),
  starts: undefined as ComposerValue | undefined,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../store/todos", async (original) => ({
  ...(await original<typeof import("../../store/todos")>()),
  addTodo: mocks.add,
}));
vi.mock("../InputComposer", () => ({
  EMPTY_COMPOSER: { text: "", images: [] },
  InputComposer: (props: {
    defaultValue?: ComposerValue;
    onChange: (value: ComposerValue) => void;
    footer: React.ReactNode;
  }) => {
    mocks.change = props.onChange;
    mocks.starts = props.defaultValue;
    return <div>{props.footer}</div>;
  },
}));

import { TodoAddRow } from "./TodoAddRow";
import { dropTodoDraft } from "./todoDraft";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<TodoAddRow project="web" placeholder="What needs doing?" />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const add = () => [...container.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Add")) as HTMLButtonElement;

describe("TodoAddRow", () => {
  it("adds what's typed from its Add button, which waits for some text", async () => {
    expect(add().disabled).toBe(true);
    act(() => mocks.change!({ text: "Fix the login", images: [] } as unknown as ComposerValue));
    expect(add().disabled).toBe(false);
    await act(async () => add().click());
    expect(mocks.add).toHaveBeenCalledWith("web", "Fix the login", "");
    expect(add().disabled).toBe(true);
  });
});

describe("the To-dos page's box", () => {
  const picker = { projects: [{ name: "web", label: "web" }, { name: "docs", label: "docs" }], projectLabel: (n: string) => n || "Inbox" };
  const typed = { text: "Fix the login", images: [{ token: "[image #1]", path: "/a.png" }] } as unknown as ComposerValue;
  const page = (project: string) =>
    act(() => root.render(<TodoAddRow key="page" keepsDraft project={project} picker={picker} placeholder="What needs doing?" />));
  const leave = () => act(() => root.render(<div />));
  const project = () => container.querySelector("[aria-label='Project for the new to-do']")?.textContent;

  beforeEach(() => {
    dropTodoDraft();
    page("");
  });

  it("keeps what's typed while the chips change, and only its project follows", async () => {
    act(() => mocks.change!(typed));
    page("docs");
    expect(project()).toBe("docs");
    await act(async () => add().click());
    expect(mocks.add).toHaveBeenCalledWith("docs", expect.stringContaining("Fix the login"), "");
    page("web");
    expect(add().disabled).toBe(true);
  });

  it("still holds it after leaving the page, until it's added or cleared", async () => {
    page("docs");
    act(() => mocks.change!(typed));
    leave();
    page("");
    expect(mocks.starts).toMatchObject(typed);
    expect(project()).toBe("docs");
    act(() => mocks.change!({ text: "", images: [] } as unknown as ComposerValue));
    leave();
    page("");
    expect(mocks.starts).toBeUndefined();
    expect(project()).toBe("Inbox");
    act(() => mocks.change!(typed));
    await act(async () => add().click());
    leave();
    page("");
    expect(mocks.starts).toBeUndefined();
  });
});
