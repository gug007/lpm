// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StepEntry } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { useSettingsStore } from "../../store/settings";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";
import { ConversationStepsRow } from "./ConversationStepsRow";
import { KeptFolds } from "./keptFolds";
import { ConversationKeptContext } from "./useKept";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({}));
vi.mock("./ConversationStepDetail", () => ({ ConversationStepDetail: () => null }));

const scope = { openFile: vi.fn(), projectName: "app" } as unknown as ConversationScope;
const step = (id: string, extra: Partial<ToolItem>): StepEntry => ({
  kind: "tool",
  id,
  item: { id, kind: "tool", what: "edit", verb: "Edited", state: "done", path: id, subject: id, ...extra },
});
const steps = [
  step("worker.ts", { added: 31, removed: 12 }),
  step("queue.ts", { added: 8, removed: 1 }),
  step("build", { what: "run", verb: "Ran", path: undefined }),
];

let host: HTMLDivElement;
let root: Root;
let kept: KeptFolds;
const said = () => host.textContent;
const fold = () => host.querySelector<HTMLButtonElement>("button[aria-expanded]")!;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  kept = new KeptFolds();
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  useSettingsStore.setState({ chatDensity: undefined });
});

const show = (over?: true, shown = steps) =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationKeptContext.Provider value={kept}>
          <ConversationStepsRow id="steps:worker.ts" steps={shown} over={over} />
        </ConversationKeptContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );

describe.each(["compact", "comfortable"] as const)("ConversationStepsRow, %s", (chatDensity) => {
  beforeEach(() => useSettingsStore.setState({ chatDensity }));

  it("draws each step until the agent writes past them, then one line for what they came to", () => {
    show();
    expect(said()).toContain("worker.ts");
    show(true);
    expect(said()).toBe("edited 2+39−13ran 1");
    expect(fold().getAttribute("aria-expanded")).toBe("false");
  });

  it("opens to the steps, and stays as the reader left it", () => {
    show(true);
    act(() => fold().click());
    expect(said()).toContain("worker.ts");
    act(() => root.render(null));
    show(true);
    expect(said()).toContain("worker.ts");
    act(() => fold().click());
    expect(said()).not.toContain("worker.ts");
  });

  it("counts a step still failed on the line, in red only when nothing worked after it", () => {
    const lint: Partial<ToolItem> = { what: "run", verb: "Ran", path: undefined, state: "failed", note: "exit 1" };
    const count = () => [...host.querySelectorAll("span")].find((span) => span.textContent === "1 failed")!;
    show(true, [...steps, step("lint", lint)]);
    expect(count().className).toContain("--accent-red-text");
    expect(said()).not.toContain("lint");
    show(true, [step("lint", { ...lint, gotPast: true }), ...steps]);
    expect(count().className).not.toContain("--accent-red");
    expect(said()).not.toContain("lint");
  });

  it("leaves steps the reader has one open in as they are", () => {
    kept.set("step:queue.ts", true);
    show(true);
    expect(said()).toContain("worker.ts");
    expect(said()).not.toContain("edited 2");
  });
});
