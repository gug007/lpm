// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ToolItem } from "../../conversation/types";
import { ConversationAgentRow } from "./ConversationAgentRow";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("./ConversationStepDetail", () => ({ ConversationStepDetail: () => null }));

let container: HTMLDivElement;
let root: Root;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: NOW });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function show(item: ToolItem, live: boolean, openAgent?: (id: string) => void) {
  const scope = { openAgent } as unknown as ConversationScope;
  const state = { live, revealed: false, stopped: new Map() };
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationStateProvider value={state}>
          <ConversationAgentRow item={item} />
        </ConversationStateProvider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const agent = (id: string, subject: string): ToolItem => ({
  id,
  kind: "tool",
  what: "other",
  verb: "Started agent",
  past: "Ran agent",
  subject,
  state: "done",
  at: NOW - 20_000,
  agent: { kind: "general-purpose" },
});

it("says in a line under a finished agent's row what it found", () => {
  const found = "**Six** functions are exported from `queue.ts`. Two of them have no callers.";
  const back: ToolItem = { ...agent("a", "List exported functions"), agent: { steps: 4, report: found, took: 9000 } };
  const line = () => container.querySelector("p")?.textContent;
  show(back, false);
  expect(line()).toBe("Six functions are exported from queue.ts");
  const row = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("List exported"))!;
  act(() => row.click());
  expect([...container.querySelectorAll("p[title]")]).toEqual([]);
  act(() => row.click());
  expect(line()).toBe("Six functions are exported from queue.ts");
});

it("offers an agent's chat, but none for a workflow, which has no chat of its own", () => {
  const openAgent = vi.fn();
  const open = () => [...container.querySelectorAll("button")].find((b) => b.textContent === "Open chat");
  show(agent("a", "List exported functions"), false, openAgent);
  act(() => open()!.click());
  expect(openAgent).toHaveBeenCalledWith("a");
  show({ ...agent("w", "Review the branch"), agent: { kind: "workflow" } }, false, openAgent);
  expect(open()).toBeUndefined();
});

it("keeps an agent that's working, or came back with nothing, to its row", () => {
  show({ ...agent("a", "List exported functions"), state: "running", agent: { now: "Reading", report: "So far." } }, true);
  expect(container.querySelector("p")).toBeNull();
  show({ ...agent("b", "Count lines per file"), agent: { steps: 2 } }, false);
  expect(container.querySelector("p")).toBeNull();
});
