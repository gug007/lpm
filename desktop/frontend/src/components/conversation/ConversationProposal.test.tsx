// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolItem } from "../../conversation/types";
import { ConversationProposal } from "./ConversationProposal";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";
import { KeptFolds } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
let kept: KeptFolds;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  kept = new KeptFolds();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const scope = { session: { provider: "claude", sessionId: "s" }, projectName: "app" } as unknown as ConversationScope;
const PLAN = "# Ship it\n\nThe build is ready.\n\n1. Build\n2. Test\n3. Tag\n4. Publish";

const item = (state: ToolItem["state"]): ToolItem => ({
  id: "p1",
  kind: "tool",
  what: "other",
  verb: "Proposing a plan",
  state,
  plan: PLAN,
});

const show = (state: ToolItem["state"], live: boolean) =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationKeptContext.Provider value={kept}>
          <ConversationStateProvider value={{ live, revealed: false, stopped: new Map() }}>
            <ConversationProposal item={item(state)} />
          </ConversationStateProvider>
        </ConversationKeptContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );

const fold = () => container.querySelector<HTMLButtonElement>("button[aria-expanded]");
const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text);

describe("ConversationProposal", () => {
  it("shows the plan while it waits on the reader", () => {
    show("running", true);
    expect(container.textContent).toContain("Waiting for your approval");
    expect(container.textContent).toContain("The build is ready.");
    expect(fold()).toBeNull();
  });

  it("folds to a line once approved, though it was read in full, and opens to the whole plan", () => {
    show("running", true);
    act(() => button("Show all")?.click());
    show("done", true);
    expect(container.textContent).toBe("PlanShip it · 4 stepsApproved");
    expect(fold()?.getAttribute("aria-expanded")).toBe("false");
    act(() => fold()?.click());
    expect(container.textContent).toContain("The build is ready.");
    expect(container.querySelector('button[aria-label="Open plan"]')).not.toBeNull();
    expect(button("Show all")).toBeUndefined();
  });

  it("folds one turned down or left behind", () => {
    show("failed", true);
    expect(container.textContent).toContain("Not approved");
    expect(container.textContent).not.toContain("The build is ready.");
    show("running", false);
    expect(container.textContent).toContain("Not approved");
  });
});
