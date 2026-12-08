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

function show(items: ToolItem[], live: boolean, extra: Partial<ConversationState> = {}) {
  const state: ConversationState = { live, revealed: false, stopped: new Map(), ...extra };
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

  it("shows only its heading while the list over the composer has the agents, until it's opened", () => {
    const items = [started("a", "List exported functions"), started("b", "Count lines per file")];
    const listed = new Set(["a", "b"]);
    show(items, true, { listed });
    expect(container.textContent).toBe("2 agents· 2 running");
    const heading = () => container.querySelector<HTMLButtonElement>("button[aria-expanded]");
    expect(heading()?.getAttribute("aria-expanded")).toBe("false");

    act(() => heading()?.click());
    expect(container.textContent).toContain("Count lines per file");
    act(() => heading()?.click());
    expect(container.textContent).not.toContain("Count lines per file");
  });

  it("opens by itself while find looks through the chat and once that list is gone", () => {
    const items = [started("a", "List exported functions"), started("b", "Count lines per file")];
    const listed = new Set(["a", "b"]);
    show(items, true, { listed, revealed: true });
    expect(container.textContent).toContain("Count lines per file");
    show(items, true, { listed });
    expect(container.textContent).not.toContain("Count lines per file");
    show(items.map((item) => ({ ...item, note: "" })), true, { listed: new Set() });
    expect(container.textContent).toContain("2 agents· all done");
    expect(container.textContent).toContain("Count lines per file");
  });
});
