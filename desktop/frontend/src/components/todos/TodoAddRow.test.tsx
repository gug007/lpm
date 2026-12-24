// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ComposerValue } from "../InputComposer";

const mocks = vi.hoisted(() => ({
  add: vi.fn(async (..._args: unknown[]) => {}),
  change: null as null | ((value: ComposerValue) => void),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../store/todos", async (original) => ({
  ...(await original<typeof import("../../store/todos")>()),
  addTodo: mocks.add,
}));
vi.mock("../InputComposer", () => ({
  EMPTY_COMPOSER: { text: "", images: [] },
  InputComposer: (props: { onChange: (value: ComposerValue) => void; footer: React.ReactNode }) => {
    mocks.change = props.onChange;
    return <div>{props.footer}</div>;
  },
}));

import { TodoAddRow } from "./TodoAddRow";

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
