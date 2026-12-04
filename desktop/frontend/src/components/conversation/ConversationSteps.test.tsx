// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StepEntry } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { useSettingsStore } from "../../store/settings";
import { ConversationSteps } from "./ConversationSteps";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({}));

let container: HTMLDivElement;
let root: Root;
const scope = { openFile: vi.fn(), projectName: "app" } as unknown as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  useSettingsStore.setState({ chatDensity: undefined });
});

const item = (id: string, extra: Partial<ToolItem>): ToolItem => ({
  id,
  kind: "tool",
  what: "run",
  verb: "Ran",
  state: "done",
  ...extra,
});
const thought = item("t", { what: "think", verb: "Thought for 24s", thinking: "Check the build first." });
const run = item("r", { subject: "npm test", code: true });
const steps: StepEntry[] = [
  { kind: "tool", id: thought.id, item: thought },
  { kind: "tool", id: run.id, item: run },
];

function show() {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationSteps steps={steps} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

describe("ConversationSteps", () => {
  it("gives each step and thought a row of a card when comfortable", () => {
    useSettingsStore.setState({ chatDensity: "comfortable" });
    show();
    expect(container.firstElementChild?.className).toContain("rounded-lg");
    expect(container.textContent).toContain("Thought for 24s");
    expect(container.querySelectorAll("button[aria-expanded]")).toHaveLength(2);
  });

  it("puts the thought at the end of its step's line, compact being the default", () => {
    show();
    expect(container.firstElementChild?.className).not.toContain("rounded-lg");
    expect(container.textContent).toBe("Rannpm test24s");
    const chip = container.querySelector<HTMLButtonElement>('button[aria-label^="Show thinking"]');
    expect(chip?.getAttribute("aria-expanded")).toBe("false");
    act(() => chip?.click());
    expect(container.textContent).toContain("Check the build first.");
    expect(chip?.getAttribute("aria-expanded")).toBe("true");
  });
});
