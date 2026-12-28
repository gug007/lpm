// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { findAgent } from "../../conversation/agentsTray";
import type { ToolItem } from "../../conversation/types";
import { ConversationAgentBody } from "./ConversationAgentBody";
import { ConversationAgentStatus } from "./ConversationAgentStatus";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { ConversationTrayRow } from "./ConversationTrayRow";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./ConversationStepDetail", () => ({ ConversationStepDetail: () => null }));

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

const audit = (extra: Partial<ToolItem>): ToolItem => ({
  id: "a",
  kind: "tool",
  what: "other",
  verb: "Started agent",
  subject: "Audit",
  state: "done",
  agent: { steps: 4 },
  ...extra,
});

// What the agent's own chat ends in, what its card says, and its line in the list.
function said(item: ToolItem) {
  const agent = findAgent([item], item.id, false)!;
  act(() =>
    root.render(
      <ConversationStateProvider value={{ live: false, revealed: false, stopped: new Map() }}>
        <ConversationAgentStatus agent={agent} main="Claude" />
        <ConversationAgentBody item={item} />
        <ConversationTrayRow agent={agent} current={false} tokens={false} onOpen={() => {}} />
      </ConversationStateProvider>,
    ),
  );
  const [status, card] = [...container.querySelectorAll("p")].map((el) => el.textContent);
  return { status, card, line: container.querySelector("[data-tray-line]")?.getAttribute("aria-label") };
}

it("says an agent cut off was stopped, as its card does, and not that it reported", () => {
  for (const item of [
    audit({ state: "running" }),
    audit({ note: "in the background", agent: { steps: 4, ended: true, quiet: true } }),
  ]) {
    const { status, card, line } = said(item);
    expect(status).toBe("Stopped · 4 steps");
    expect(card).toContain("Agent · Stopped · 4 steps");
    expect(line).toBe("Audit: Stopped · 4 steps");
    expect(container.querySelectorAll('[aria-label="Stopped"]')).toHaveLength(3);
  }
});

it("says its report went to main only once main has it", () => {
  expect(said(audit({ agent: { steps: 4, took: 42 } })).status).toBe("Back after 42s · 4 steps · its report went to Claude");
  expect(said(audit({ note: "in the background", agent: { steps: 4, ended: true } })).status).toBe("Back · 4 steps");
});
