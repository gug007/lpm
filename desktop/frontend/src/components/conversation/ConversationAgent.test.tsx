// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolItem } from "../../conversation/types";
import { ConversationAgent } from "./ConversationAgent";
import { ConversationScopeContext, type ConversationScope, type ConversationState } from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));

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

function show(item: ToolItem, live: boolean, openAgent?: (id: string) => void, listed?: ReadonlySet<string>) {
  const state: ConversationState = { live, revealed: false, stopped: new Map(), listed };
  const scope = { openAgent } as unknown as ConversationScope;
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationStateProvider value={state}>
          <ConversationAgent item={item} />
        </ConversationStateProvider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const working: ToolItem = {
  id: "a",
  kind: "tool",
  what: "other",
  verb: "Running agent",
  past: "Ran agent",
  subject: "Find every caller of sendWebhook",
  state: "running",
  at: NOW - 38_000,
  agent: { kind: "Explore", steps: 7, now: "Searching sendWebhook(" },
};

describe("ConversationAgent", () => {
  it("shows how long a working subagent has been at it, its steps and the newest", () => {
    show(working, true);
    expect(container.textContent).toContain("Explore agent · 38s · 7 steps");
    expect(container.textContent).toContain("Searching sendWebhook(");
    act(() => vi.advanceTimersByTime(2000));
    expect(container.textContent).toContain("Explore agent · 40s · 7 steps");
  });

  it("keeps only what it came back with once it's over", () => {
    show({ ...working, verb: "Ran agent", state: "done", agent: { kind: "Explore", took: 41, steps: 9 } }, true);
    expect(container.textContent).toContain("Explore agent · 41s · 9 steps");
    show(working, false);
    expect(container.textContent).toContain("Explore agent · Stopped · 7 steps");
    expect(container.textContent).not.toContain("Searching sendWebhook(");
  });

  it("shows only what it was asked while the list over the composer has it, until it's opened", () => {
    show(working, true, undefined, new Set(["a"]));
    expect(container.textContent).toBe("Find every caller of sendWebhook· running");
    act(() => container.querySelector<HTMLButtonElement>("button")?.click());
    expect(container.textContent).toContain("Explore agent · 38s · 7 steps");
    show({ ...working, state: "done", agent: { kind: "Explore", took: 41 } }, true, undefined, new Set());
    expect(container.textContent).toContain("Explore agent · 41s");
    expect(container.textContent).not.toContain("· done");
  });

  it("shows a workflow at work in the background, with no chat of its own to open", () => {
    const openAgent = vi.fn();
    const workflow: ToolItem = {
      ...working,
      verb: "Started workflow",
      past: "Ran workflow",
      subject: "zod4-migration-map",
      state: "done",
      note: "in the background",
      agent: { kind: "workflow", now: "2 working, 1 back · map-routes" },
    };
    show(workflow, true, openAgent);
    expect(container.textContent).toContain("Workflow · 38s · in the background");
    expect(container.textContent).toContain("2 working, 1 back · map-routes");
    expect(container.textContent).not.toContain("Open its chat");
    show(working, true, openAgent);
    expect(container.textContent).toContain("Open its chat");
  });
});
