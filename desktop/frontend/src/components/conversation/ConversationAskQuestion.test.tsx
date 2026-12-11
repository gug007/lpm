// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import type { ClosingQuestion } from "../../conversation/closingQuestion";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null, tail: vi.fn(() => ["› Ask Codex to do anything"]) }));
vi.mock("../../agentDialogScreen", () => ({ useAgentDialog: () => screen.dialog }));
vi.mock("../../conversation/useAgentScreenTail", () => ({ useAgentScreenTail: screen.tail }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const showTerminal = vi.fn();
const send = vi.fn((_text: string) => true);
const scope = { projectName: "storefront", session: { provider: "codex", sessionId: "s" }, send } as unknown as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  screen.dialog = null;
  screen.tail.mockClear();
  send.mockClear();
  showTerminal.mockClear();
  vi.mocked(focusComposer).mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(question: ClosingQuestion | null) {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Codex" since={null} question={question} onShowTerminal={showTerminal} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const button = (text: string) => [...container.querySelectorAll("button")].find((b) => b.textContent === text)!;
const yesNo: ClosingQuestion = { question: "Want me to wire it into the sidebar nav next?", options: ["Yes", "No"] };

describe("ConversationAsk, waiting on the question its reply ends on", () => {
  it("names the question in a line, as the reply already asks it whole, not the terminal's screen", () => {
    show(yesNo);
    expect(container.querySelector("section")?.getAttribute("aria-label")).toBe("Codex's question");
    expect(container.textContent).toContain("Wire it into the sidebar nav next?");
    expect(container.textContent).not.toContain("Want me to");
    expect(container.querySelector("[title]")?.getAttribute("title")).toBe("Want me to wire it into the sidebar nav next?");
    expect(container.querySelector("pre")).toBeNull();
    expect(screen.tail).not.toHaveBeenCalled();
  });

  it("sends an answer it offers as it is, once", () => {
    show(yesNo);
    act(() => button("Yes").click());
    expect(send).toHaveBeenCalledWith("Yes");
    expect(container.textContent).toBe("Sent");
  });

  it("takes any other answer in the message box", () => {
    show({ question: "What should the toggle be called?", options: [] });
    act(() => button("Reply below…").click());
    expect(focusComposer).toHaveBeenCalledWith("t");
    expect(send).not.toHaveBeenCalled();
  });

  it("shows the terminal's screen on a click, with the way there", () => {
    show(yesNo);
    const toggle = container.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("pre")?.textContent).toBe("› Ask Codex to do anything");
    act(() => button("Answer in terminal").click());
    expect(showTerminal).toHaveBeenCalled();
  });

  it("leaves a dialog on screen to the dialog's own card", () => {
    screen.dialog = {
      question: "Run the migration?",
      details: [],
      options: [{ key: "1", label: "Yes", description: "", selected: true, typed: false }],
    };
    show(yesNo);
    expect(container.textContent).toContain("Run the migration?");
    expect(container.textContent).not.toContain("sidebar nav");
  });

  it("points to the terminal, with its screen, without a question", () => {
    show(null);
    expect(container.textContent).toContain("Codex needs you");
    expect(container.querySelector("pre")?.textContent).toBe("› Ask Codex to do anything");
  });
});
