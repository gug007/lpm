// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolItem } from "../../conversation/types";
import { ConversationThought } from "./ConversationThought";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const thought = (extra: Partial<ToolItem> = {}): ToolItem => ({
  id: "k",
  kind: "tool",
  what: "think",
  verb: "Thought for 31s",
  state: "done",
  ...extra,
});

describe("ConversationThought", () => {
  it("opens to the words the agent kept", () => {
    act(() => root.render(<ConversationThought item={thought({ thinking: "Check the queue first. Then the lock." })} />));
    expect(container.textContent).toBe("Thought for 31s·Check the queue first");
    act(() => container.querySelector("button")?.click());
    expect(container.textContent).toContain("Check the queue first.");
  });

  it("is only a line when the words weren't kept", () => {
    act(() => root.render(<ConversationThought item={thought()} />));
    expect(container.textContent).toBe("Thought for 31s");
    expect(container.querySelector("button")).toBeNull();
  });
});
