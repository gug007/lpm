// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import type { McpFormField } from "../../agentDialogMcpForm";
import { forgetOwnAnswers, handBackOwnAnswer } from "../../conversation/ownAnswer";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  answer: vi.fn(async () => "sent" as const),
  form: vi.fn(async () => "sent" as const),
}));
vi.mock("../../agentDialogScreen", () => ({
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
  actOnMcpForm: screen.form,
}));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));
vi.mock("../../conversation/ownAnswer", () => ({ forgetOwnAnswers: vi.fn(), handBackOwnAnswer: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const scope = { projectName: "storefront", session: { provider: "claude", sessionId: "s" } } as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.clearAllMocks();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function show(dialog: AgentDialog | null) {
  screen.dialog = dialog;
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Claude" since={null} onShowTerminal={() => {}} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

async function press(label: string) {
  const button = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes(label));
  await act(async () => {
    button!.click();
    await vi.advanceTimersByTimeAsync(0);
  });
}

const email: McpFormField = { label: "Email", kind: "text", required: true, value: "", description: "", current: true };
const form = (error?: string): AgentDialog => ({
  question: "A few details",
  details: [],
  options: [],
  mcpForm: { server: "releases", message: "A few details", fields: [{ ...email, ...(error && { error }) }], above: 0, below: 0 } as AgentDialog["mcpForm"],
});

describe("an MCP form once accepted", () => {
  it("stays up while the agent keeps it, and takes another try", async () => {
    show(form());
    await press("Accept");
    expect(container.textContent).not.toContain("Sent");
    expect(container.textContent).toContain("Sending…");
    show(form("This field is required"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1000)));
    expect(container.textContent).toContain("This field is required");
    expect(container.textContent).toContain("Accept");
    await press("Accept");
    expect(screen.form).toHaveBeenCalledTimes(2);
  });

  it("is sent once it has gone from the screen", async () => {
    show(form());
    await press("Accept");
    show(null);
    expect(container.textContent).toBe("Sent");
  });

  it("makes way for the next question", async () => {
    show(form());
    await press("Accept");
    show(review);
    expect(container.textContent).toContain("Submit answers");
  });
});

const review: AgentDialog = {
  question: "Review your answers",
  details: ["Color → Mint"],
  options: [
    { key: "1", label: "Submit answers", description: "", selected: true, typed: false },
    { key: "2", label: "Cancel", description: "", selected: false, typed: false },
  ],
  tabs: ["Color", "Size", "Submit"].map((label, i) => ({ label, done: true, current: i === 2 })),
};

describe("a form's last step", () => {
  it("hands an own answer back when it's cancelled", async () => {
    show(review);
    await press("Cancel");
    expect(handBackOwnAnswer).toHaveBeenCalledWith("t", review);
    expect(forgetOwnAnswers).not.toHaveBeenCalled();
  });

  it("forgets it once the answers are submitted", async () => {
    show(review);
    await press("Submit answers");
    expect(forgetOwnAnswers).toHaveBeenCalledWith("t");
    expect(handBackOwnAnswer).not.toHaveBeenCalled();
  });
});
