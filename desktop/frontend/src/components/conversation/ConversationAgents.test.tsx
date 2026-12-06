// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolItem } from "../../conversation/types";
import { ConversationAgents } from "./ConversationAgents";
import { type ConversationState } from "./conversationScope";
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

function show(items: ToolItem[], live: boolean) {
  const state: ConversationState = { live, revealed: false, stopped: new Map() };
  act(() =>
    root.render(
      <ConversationStateProvider value={state}>
        <ConversationAgents items={items} />
      </ConversationStateProvider>,
    ),
  );
}

const started = (id: string, subject: string): ToolItem => ({
  id,
  kind: "tool",
  what: "other",
  verb: "Started agent",
  past: "Ran agent",
  subject,
  state: "done",
  note: "in the background",
  at: NOW - 20_000,
  agent: { kind: "general-purpose", now: "Running perl -e 'sleep 60'" },
});

describe("ConversationAgents", () => {
  it("counts agents sent to the background as running until they're back", () => {
    const scout = started("a", "List exported functions");
    const counter = started("b", "Count lines per file");
    show([scout, counter], false);
    expect(container.textContent).toContain("2 running");
    expect(container.textContent).not.toContain("all done");
    expect(container.querySelectorAll('[aria-label="Running"]').length).toBe(2);
    expect(container.textContent).toContain("Running perl -e 'sleep 60'");

    show([{ ...scout, note: "", agent: { kind: "general-purpose", report: "4 functions" } }, counter], false);
    expect(container.textContent).toContain("1 running");
    show([{ ...scout, note: "" }, { ...counter, note: "" }], false);
    expect(container.textContent).toContain("all done");
  });
});
