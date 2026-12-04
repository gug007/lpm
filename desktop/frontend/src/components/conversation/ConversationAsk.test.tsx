// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  answer: vi.fn(async () => "sent" as const),
}));
vi.mock("../../agentDialogScreen", () => ({
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
}));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn() }));

let container: HTMLDivElement;
let root: Root;
const showTerminal = vi.fn();
const scope = { projectName: "storefront", session: { provider: "claude", sessionId: "s" } } as ConversationScope;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  screen.answer.mockClear();
  showTerminal.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(dialog: AgentDialog | null, since: number | null = Date.now() - 65_000) {
  screen.dialog = dialog;
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationAsk terminalId="t" agent="Claude" since={since} onShowTerminal={showTerminal} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const question: AgentDialog = {
  question: "Show Apple Pay only where the browser supports it?",
  details: [],
  options: [
    { key: "1", label: "Yes, hide it elsewhere (Recommended)", description: "Checks ApplePaySession first", selected: true, typed: false },
    { key: "2", label: "Show it everywhere", description: "", selected: false, typed: false },
    { key: "3", label: "Type something.", description: "", selected: false, typed: true },
  ],
};

const buttons = () => [...container.querySelectorAll("button")];

describe("ConversationAsk", () => {
  it("says who asks and for how long, over the question and its answers", () => {
    show(question);
    expect(container.textContent).toContain("Claude is asking");
    expect(container.textContent).toContain("waiting 1m");
    expect(container.querySelector("section")?.getAttribute("aria-label")).toBe("Claude's question");
    const [, first, second, third] = buttons();
    expect(first.textContent).toBe("1Yes, hide it elsewhereRecommendedChecks ApplePaySession first");
    expect(second.textContent).toBe("2Show it everywhere");
    expect(third.textContent).toBe("3Something elseType it in the terminal");
  });

  it("answers with the option's key, and opens the terminal for one typed there", async () => {
    show(question);
    await act(async () => buttons()[3].click());
    expect(screen.answer).toHaveBeenCalledWith("t", question, question.options[2]);
    expect(showTerminal).toHaveBeenCalled();
    expect(container.textContent).toBe("Sent");
  });

  it("ticks a pick-many question's boxes in place, and submits with Tab", async () => {
    const many: AgentDialog = {
      question: "Which colors do you like?",
      details: [],
      options: [
        { key: "1", label: "Red", description: "", selected: true, typed: false, checked: false },
        { key: "2", label: "Green", description: "", selected: false, typed: false, checked: true },
      ],
      submit: { key: "\t", label: "Submit", description: "", selected: false, typed: false },
    };
    show(many);
    const [, red, green, submit] = buttons();
    expect(red.getAttribute("aria-pressed")).toBe("false");
    expect(green.getAttribute("aria-pressed")).toBe("true");
    expect(submit.textContent).toBe("⇥Submit");
    expect(submit.getAttribute("aria-keyshortcuts")).toBe("Tab");
    await act(async () => red.click());
    expect(screen.answer).toHaveBeenCalledWith("t", many, many.options[0]);
    expect(container.textContent).not.toBe("Sent");
    await act(async () => submit.click());
    expect(screen.answer).toHaveBeenLastCalledWith("t", many, many.submit);
    expect(container.textContent).toBe("Sent");
  });

  it("moves to the message box after a deny, for what to do instead", async () => {
    const access: AgentDialog = {
      question: "Claude wants to use Calculator",
      details: ["Check a sum for the test"],
      options: [
        { key: "1", label: "Deny, and tell Claude what to do differently", description: "", selected: true, typed: false },
        { key: "2", label: "Allow for this session (1 app)", description: "", selected: false, typed: false },
      ],
      unnumbered: true,
    };
    show(access);
    expect(container.textContent).toContain("Claude wants to use Calculator");
    await act(async () => buttons()[1].click());
    expect(screen.answer).toHaveBeenCalledWith("t", access, access.options[0]);
    expect(focusComposer).toHaveBeenCalledWith("t");
  });

  it("points to the terminal when there is no question to read", () => {
    show(null, null);
    expect(container.textContent).toBe("Claude needs youAnswer in terminal");
    act(() => buttons()[0].click());
    expect(showTerminal).toHaveBeenCalled();
  });
});
