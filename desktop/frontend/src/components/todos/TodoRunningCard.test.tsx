// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
const openTab = vi.hoisted(() => vi.fn());
vi.mock("../../todoChat", () => ({ openTodoChat: openTab }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [] as unknown[] })) };
});

import { useAppStore } from "../../store/app";
import type { Todo } from "../../todos";
import { TodoMark } from "./TodoMark";
import { TodoRunningCard } from "./TodoRunningCard";

const todo = { id: "1", status: "running", agent: "codex", tab: "shop|t-1", runAt: 1 } as Todo;
const agentSays = (value: string, paneID = "t-1") =>
  useAppStore.setState({ projects: [{ name: "shop", statusEntries: [{ key: "codex_1", value, paneID }] }] } as never);

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = () => act(() => root.render(<TodoRunningCard todo={todo} />));

describe("a running to-do's card", () => {
  it("says it's working while the agent is", () => {
    agentSays("Running");
    show();
    expect(host.textContent).toContain("Codex is working");
  });

  it("says when the agent waits for an answer, and goes back once it goes on", () => {
    agentSays("Waiting");
    show();
    expect(host.textContent).toContain("Codex needs you");
    expect(host.textContent).toContain("Answer in its tab and it carries on.");
    act(() => host.querySelector("button")!.click());
    expect(openTab).toHaveBeenCalledWith(todo);

    act(() => agentSays("Running"));
    expect(host.textContent).toContain("Codex is working");
  });

  it("goes by the agent in its own tab", () => {
    agentSays("Waiting", "t-2");
    show();
    expect(host.textContent).toContain("Codex is working");
  });

  it("marks the row with a bell in place of the spinner", () => {
    act(() => root.render(<TodoMark todo={todo} asks onToggle={() => {}} />));
    expect(host.querySelector("[role=img]")!.getAttribute("aria-label")).toBe("Needs you");
    expect(host.querySelector(".animate-spin")).toBeNull();
  });
});
