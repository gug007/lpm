// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import type { ToolItem } from "../../conversation/types";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null }));
vi.mock("../../agentDialogScreen", () => ({
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: vi.fn(async () => "sent"),
  writeAgentDialog: vi.fn(async () => "sent"),
}));
vi.mock("../../../bridge/commands", () => ({
  AgentConversationDetail: vi.fn(async (_p: string, _a: string, _s: string, id: string) => ({
    ok: true,
    parts: [{ style: "code", label: "Command", text: id === "b" ? "sleep 1 && echo two" : `call ${id}` }],
  })),
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const scope = { projectName: "storefront", session: { provider: "claude", sessionId: "s" } } as ConversationScope;
const asking = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  asking.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(dialog: AgentDialog | null, props: { late?: boolean; steps?: ToolItem[] } = {}) {
  screen.dialog = dialog;
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Claude" since={null} onAsking={asking} onShowTerminal={() => {}} {...props} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const run = (id: string, command: string): ToolItem => ({
  id, kind: "tool", what: "run", verb: "Running", state: "running", subject: command, command,
});
const proceed = (command: string): AgentDialog => ({
  question: "Do you want to proceed?",
  details: ["Bash command", command],
  options: [
    { key: "1", label: "Yes", description: "", selected: true, typed: false },
    { key: "2", label: "No", description: "", selected: false, typed: false },
  ],
});

describe("ConversationAsk once the status moved on", () => {
  it("keeps a question still on screen, and says so", () => {
    show(proceed("echo two"), { late: true });
    expect(container.querySelector("section")?.textContent).toContain("Claude wants to run a command");
    expect(asking).toHaveBeenLastCalledWith(true);
  });

  it("shows nothing once the question is gone", () => {
    show(null, { late: true });
    expect(container.textContent).toBe("");
    expect(asking).toHaveBeenLastCalledWith(false);
  });
});

describe("ConversationAsk of several calls at once", () => {
  it("shows the call the question is about, not the newest", async () => {
    show(proceed("sleep 1 && echo two"), { steps: [run("a", "ls"), run("b", "sleep 1 && echo two"), run("c", "echo three")] });
    await act(async () => {});
    expect(container.textContent).toContain("Claude wants to run a command");
    expect(container.textContent).toContain("sleep 1 && echo two");
    expect(container.textContent).not.toContain("echo three");
    expect(container.textContent).not.toContain("call c");
  });
});
