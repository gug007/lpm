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

function show(shown: StepEntry[] = steps) {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationSteps steps={shown} />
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

  it("gives a thought its first sentence on its own line, compact being the default", () => {
    show();
    expect(container.firstElementChild?.className).not.toContain("rounded-lg");
    expect(container.textContent).toBe("Thought for 24s·Check the build firstRannpm test");
    const open = container.querySelector<HTMLButtonElement>("button[aria-expanded]");
    act(() => open?.click());
    expect(container.textContent).toContain("Check the build first.");
  });

  it("puts a thought with no words at the end of its step's line", () => {
    const bare = item("b", { what: "think", verb: "Thought for 24s" });
    show([{ kind: "tool", id: bare.id, item: bare }, steps[1]]);
    expect(container.textContent).toBe("Rannpm test24sThought for 24s");
    expect(container.querySelector('button[aria-label^="Show thinking"]')).toBeNull();
  });

  const mark = () => container.querySelector('[role="img"]')?.getAttribute("aria-label");
  const failing = (id: string) => item(id, { state: "failed", subject: id });

  it("marks commands done when only some failed, the count telling the rest", () => {
    const calls = [item("a", { subject: "a" }), failing("b"), failing("c")];
    show([{ kind: "commands", id: "cmds", calls }]);
    expect(mark()).toBe("Done");
    expect(container.textContent).toContain("Ran 3 commands· 2 failed");
  });

  it("marks commands failed when every one failed", () => {
    show([{ kind: "commands", id: "cmds", calls: [failing("a"), failing("b")] }]);
    expect(mark()).toBe("Failed");
  });

  it("counts a failed read among lookups", () => {
    const calls = [item("a", { what: "read", subject: "a" }), item("b", { what: "read", state: "failed", subject: "b" })];
    show([{ kind: "lookups", id: "reads", calls }]);
    expect(mark()).toBe("Done");
    expect(container.textContent).toContain("Read 2 files· 1 failed");
  });

  const tonesOf = (text: string) =>
    [...container.querySelectorAll("span")].find((span) => span.textContent === text)?.className ?? "";
  const markTone = (label: string) => container.querySelector(`[aria-label="${label}"]`)?.getAttribute("class") ?? "";

  it("draws finished steps quieter than the agent's words when compact, with no green", () => {
    useSettingsStore.setState({ chatDensity: "compact" });
    show([{ kind: "tool", id: "r", item: run }]);
    expect(tonesOf("Ran")).toContain("--text-faint");
    expect(tonesOf("npm test")).toContain("--text-muted");
    expect(markTone("Done")).toContain("--text-faint");
  });

  it.each(["compact", "comfortable"] as const)("reddens only the mark of a failed step, %s", (chatDensity) => {
    useSettingsStore.setState({ chatDensity });
    show([{ kind: "tool", id: "f", item: item("f", { subject: "npm test", state: "failed", note: "exit 1" }) }]);
    expect(markTone("Failed")).toContain("--accent-red");
    expect(tonesOf("· exit 1")).toContain(chatDensity === "compact" ? "--text-faint" : "--text-muted");
    expect(container.innerHTML.split("--accent-red")).toHaveLength(2);
  });

  it("counts failures in red only while nothing worked after them", () => {
    const calls = [item("a", { subject: "a" }), failing("b")];
    show([{ kind: "commands", id: "cmds", calls }]);
    expect(tonesOf("· 1 failed")).toContain("--accent-red-text");
    const past = { ...failing("b"), gotPast: true as const };
    show([{ kind: "commands", id: "cmds", calls: [calls[0], past] }]);
    expect(tonesOf("· 1 failed")).not.toContain("--accent-red");
  });

  it("leaves the comfortable chat's cards as they were", () => {
    useSettingsStore.setState({ chatDensity: "comfortable" });
    show([{ kind: "tool", id: "r", item: run }]);
    expect(tonesOf("Ran")).toContain("--text-secondary");
    expect(tonesOf("npm test")).toContain("--text-primary");
    expect(markTone("Done")).toContain("--accent-green");
  });
});
