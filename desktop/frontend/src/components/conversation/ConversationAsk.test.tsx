// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import { settleAskAnswer, useAskAnswer } from "../../store/askAnswer";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({
  dialog: null as AgentDialog | null,
  answer: vi.fn(async () => "sent" as const),
  write: vi.fn(async () => "sent" as const),
}));
vi.mock("../../agentDialogScreen", () => ({
  settledAgentDialog: async (_terminalId: string, shown: AgentDialog) => shown,
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
  writeAgentDialog: screen.write,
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
  screen.write.mockClear();
  showTerminal.mockClear();
  vi.mocked(focusComposer).mockReset();
  useAskAnswer.setState({ targets: {}, sent: {} });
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
    { key: "3", label: "Type something.", description: "", selected: false, typed: true, input: true, text: "" },
    { key: "4", label: "Chat about this", description: "", selected: false, typed: true, chat: true },
  ],
};

const buttons = () => [...container.querySelectorAll("button")];
const button = (text: string) => buttons().find((b) => b.textContent === text)!;

function typeIn(input: HTMLInputElement, text: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    set.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("ConversationAsk", () => {
  it("says how long it has waited on the question's own line, over its answers", () => {
    show(question);
    expect(container.textContent).toMatch(/^Show Apple Pay only where the browser supports it\?waiting 1m/);
    expect(buttons()[0].getAttribute("aria-label")).toBe("Answer in terminal");
    expect(container.querySelector("section")?.getAttribute("aria-label")).toBe("Claude's question");
    const [, first, second, third, fourth] = buttons();
    expect(first.textContent).toBe("1Yes, hide it elsewhereRecommendedChecks ApplePaySession first");
    expect(second.textContent).toBe("2Show it everywhere");
    expect(third.textContent).toBe("3Something else");
    expect(fourth.textContent).toBe("Chat about this instead");
    expect(fourth.getAttribute("aria-keyshortcuts")).toBe("4");
  });

  it("answers with the option's key", async () => {
    show(question);
    await act(async () => buttons()[2].click());
    expect(screen.answer).toHaveBeenCalledWith("t", question, question.options[1]);
    expect(showTerminal).not.toHaveBeenCalled();
    expect(container.textContent).toBe("Sent");
  });

  it("writes an answer of one's own in the message box, until another answer is picked", async () => {
    vi.mocked(focusComposer).mockReturnValue(true);
    show(question);
    await act(async () => buttons()[3].click());
    expect(focusComposer).toHaveBeenCalledWith("t");
    expect(useAskAnswer.getState().targets.t).toEqual({ dialog: question, option: question.options[2] });
    expect(container.querySelector("input")).toBeNull();
    expect(container.textContent).toContain("Write it in the message box below.");
    expect(buttons()[3].className).toContain("accent-amber)_55%");
    expect(buttons()[1].className).not.toContain("accent-amber)_55%");
    await act(async () => buttons()[1].click());
    expect(useAskAnswer.getState().targets.t).toBeUndefined();
    expect(screen.answer).toHaveBeenCalledWith("t", question, question.options[0]);
  });

  it("writes an answer of one's own in the card when there is no message box", async () => {
    const held = { ...question, options: question.options.map((o) => (o.input ? { ...o, text: "Only on Safari" } : o)) };
    show(held);
    expect(buttons()[3].textContent).toBe("3Something else“Only on Safari”");
    await act(async () => buttons()[3].click());
    expect(screen.answer).not.toHaveBeenCalled();
    expect(showTerminal).not.toHaveBeenCalled();
    const field = container.querySelector<HTMLInputElement>('input[aria-label="Your answer"]')!;
    expect(field.value).toBe("Only on Safari");
    expect(document.activeElement).toBe(field);
    typeIn(field, "Only where it's set up");
    await act(async () => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(screen.write).toHaveBeenCalledWith("t", held, held.options[2], "Only where it's set up", false);
    expect(container.textContent).toBe("Sent");
  });

  it("sends nothing for an empty answer, and Cancel closes the field", async () => {
    show(question);
    await act(async () => buttons()[3].click());
    expect((button("Send") as HTMLButtonElement).disabled).toBe(true);
    await act(async () => button("Cancel").click());
    expect(container.querySelector("input")).toBeNull();
    expect(screen.write).not.toHaveBeenCalled();
  });

  it("chats about the question by answering it, then moves to the message box", async () => {
    show(question);
    await act(async () => buttons()[4].click());
    expect(screen.answer).toHaveBeenCalledWith("t", question, question.options[3]);
    expect(showTerminal).not.toHaveBeenCalled();
    expect(focusComposer).toHaveBeenCalledWith("t");
    expect(container.textContent).toBe("Sent");
  });

  it("stays answered while the keys sent move the highlight, until another question", async () => {
    show(question);
    await act(async () => buttons()[4].click());
    const moving = { ...question, options: question.options.map((o) => ({ ...o, selected: o.key === "2" })) };
    show(moving);
    expect(container.textContent).toBe("Sent");
    show({ ...question, question: "Ship it today?" });
    expect(container.textContent).toContain("Ship it today?");
    await act(async () => buttons()[4].click());
    show(null);
    show(question);
    expect(container.textContent).toContain(question.question);
  });

  it("is answered once the message box sends the answer, and asks the next question", () => {
    show(question);
    const answered = { dialog: question, option: question.options[2] };
    act(() => settleAskAnswer("t", answered));
    expect(container.textContent).toBe("Sent");
    const typed = { ...question.options[2], label: "Only on Safari" };
    show({ ...question, options: question.options.map((o) => (o.key === "3" ? typed : o)) });
    expect(container.textContent).toBe("Sent");
    show(null);
    expect(container.textContent).toBe("Sent");
    show({ ...question, question: "And Google Pay?" });
    expect(container.textContent).toContain("And Google Pay?");
  });

  it("asks again when the next prompt differs only past its first lines", async () => {
    const asks = (call: string): AgentDialog => ({
      question: "Do you want to proceed?",
      details: ["Bash command", "python3 - <<'PY'", "import db"],
      more: [call, "PY"],
      options: [
        { key: "1", label: "Yes", description: "", selected: true, typed: false },
        { key: "2", label: "No", description: "", selected: false, typed: false },
      ],
    });
    show(asks("db.report()"));
    await act(async () => button("1Yes").click());
    expect(container.textContent).toBe("Sent");
    show(asks("db.drop_all()"));
    expect(container.textContent).toContain("Claude wants to run a command");
    expect(container.textContent).toContain("db.drop_all()");
  });

  it("isn't answered by what the message box sent before it came up, or to a form that goes on", () => {
    settleAskAnswer("t", { dialog: question, option: question.options[2] });
    show(question);
    expect(container.textContent).toContain(question.question);
    const tabs = [
      { label: "Pay", done: false, current: true },
      { label: "Submit", done: true, current: false },
    ];
    act(() => settleAskAnswer("t", { dialog: { ...question, tabs }, option: question.options[2] }));
    expect(container.textContent).toContain(question.question);
  });

  it("tells a plan what to change, or approves it with that", async () => {
    const plan: AgentDialog = {
      question: "Would you like to proceed?",
      details: [],
      options: [
        { key: "1", label: "Yes, and use auto mode", description: "", selected: true, typed: false },
        { key: "2", label: "Yes, manually approve edits", description: "", selected: false, typed: false },
        { key: "3", label: "Tell Claude what to change", description: "", selected: false, typed: true, input: true, text: "", approves: true },
      ],
    };
    show(plan);
    await act(async () => buttons()[3].click());
    const field = container.querySelector<HTMLInputElement>('input[aria-label="What to change"]')!;
    expect(field.placeholder).toBe("Tell Claude what to change");
    typeIn(field, "Keep the old total");
    await act(async () => button("Approve with this feedback").click());
    expect(screen.write).toHaveBeenCalledWith("t", plan, plan.options[2], "Keep the old total", true);
  });

  it("adds an answer of one's own to a pick-many question, which Submit still sends", async () => {
    const many: AgentDialog = {
      question: "Which extras?",
      details: [],
      options: [
        { key: "1", label: "Gift wrap", description: "", selected: true, typed: false, checked: false },
        { key: "2", label: "Type something", description: "", selected: false, typed: true, checked: false, input: true, text: "" },
      ],
      submit: { key: "\t", label: "Submit", description: "", selected: false, typed: false },
    };
    show(many);
    await act(async () => buttons()[2].click());
    typeIn(container.querySelector("input")!, "Bow tie");
    await act(async () => button("Add").click());
    expect(screen.write).toHaveBeenCalledWith("t", many, many.options[1], "Bow tie", false);
    expect(container.textContent).not.toBe("Sent");
    expect(container.querySelector("input")).toBeNull();
  });

  const extras: AgentDialog = {
    question: "Which parts?",
    details: [],
    options: [
      { key: "1", label: "Search", description: "", selected: true, typed: false, checked: false },
      { key: "2", label: "Type something", description: "", selected: false, typed: true, checked: false, input: true, text: "" },
    ],
    submit: { key: "\t", label: "Submit", description: "", selected: false, typed: false },
  };

  it("sends an own choice typed but not added along with Submit, past a box ticked meanwhile", async () => {
    show(extras);
    await act(async () => buttons()[2].click());
    typeIn(container.querySelector("input")!, "Blog");
    await act(async () => buttons()[1].click());
    expect(container.querySelector("input")!.value).toBe("Blog");
    const order: string[] = [];
    screen.write.mockImplementationOnce(async () => (order.push("own"), "sent" as const));
    screen.answer.mockImplementationOnce(async () => (order.push("submit"), "sent" as const));
    await act(async () => button("⇥Submit").click());
    expect(screen.write).toHaveBeenCalledWith("t", extras, extras.options[1], "Blog");
    expect(order).toEqual(["own", "submit"]);
  });

  it("takes two clicks on Send as one answer", async () => {
    show(question);
    await act(async () => buttons()[3].click());
    typeIn(container.querySelector("input")!, "Mint");
    let done = (_result: "sent") => {};
    screen.write.mockImplementationOnce(() => new Promise((resolve) => (done = resolve)));
    const send = button("Send");
    act(() => send.click());
    act(() => send.click());
    await act(async () => done("sent"));
    expect(screen.write).toHaveBeenCalledTimes(1);
  });

  it("keeps words written for one question of a form with that question", async () => {
    const tabs = (at: number) => ["Color", "Size"].map((label, i) => ({ label, done: false, current: i === at }));
    const color = { ...question, question: "Which color?", tabs: tabs(0) };
    const size = { ...question, question: "Which size?", tabs: tabs(1) };
    show(color);
    await act(async () => buttons().find((b) => b.textContent?.includes("Something else"))!.click());
    typeIn(container.querySelector("input")!, "Mint");
    show(size);
    expect(container.querySelector("input")).toBeNull();
    show(color);
    expect(container.querySelector("input")!.value).toBe("Mint");
    await act(async () => button("Cancel").click());
    expect(container.querySelector("input")).toBeNull();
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

  it("approves or denies with words for the agent, as Tab amends in the terminal", async () => {
    const bash: AgentDialog = {
      question: "Do you want to proceed?",
      details: ["echo hi > out.txt"],
      options: [
        { key: "1", label: "Yes", description: "", selected: true, typed: false, amends: true },
        { key: "2", label: "Yes, and always allow access to src/", description: "", selected: false, typed: false },
        { key: "3", label: "No", description: "", selected: false, typed: false, amends: true },
      ],
    };
    show(bash);
    const pen = (label: string) => container.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;
    expect(buttons().map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual([
      "Answer in terminal",
      "1Yes",
      "Yes, and tell Claude what to do next",
      "2Yes, and always allow access to src/",
      "3No",
      "No, and tell Claude what to do differently",
    ]);
    const no = { ...bash.options[2], label: "No, and tell Claude what to do differently", typed: true, input: true, amends: true, text: "" };
    vi.mocked(focusComposer).mockReturnValue(true);
    await act(async () => pen("No, and tell Claude what to do differently").click());
    expect(pen("No, and tell Claude what to do differently").getAttribute("aria-pressed")).toBe("true");
    expect(useAskAnswer.getState().targets.t).toEqual({ dialog: bash, option: no });
    expect(container.textContent).toContain("Write it in the message box below.");
    vi.mocked(focusComposer).mockReturnValue(false);
    useAskAnswer.setState({ targets: {}, sent: {} });
    await act(async () => pen("Yes, and tell Claude what to do next").click());
    const field = container.querySelector<HTMLInputElement>('input[aria-label="What to do next"]')!;
    expect(field.placeholder).toBe("Tell Claude what to do next");
    typeIn(field, "Then commit it");
    await act(async () => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(screen.write).toHaveBeenCalledWith(
      "t",
      bash,
      expect.objectContaining({ key: "1", amends: true, label: "Yes, and tell Claude what to do next" }),
      "Then commit it",
      false,
    );
    expect(screen.answer).not.toHaveBeenCalled();
  });

  it("points to the terminal when there is no question to read", () => {
    show(null, null);
    expect(container.textContent).toBe("Claude needs youAnswer in terminal");
    act(() => buttons()[0].click());
    expect(showTerminal).toHaveBeenCalled();
  });

  it("asks again when the same question is still up after an answer", async () => {
    vi.useFakeTimers();
    try {
      show(question);
      await act(async () => buttons()[1].click());
      expect(container.textContent).toBe("Sent");
      act(() => vi.advanceTimersByTime(2500));
      expect(container.textContent).toContain("Show it everywhere");
      await act(async () => buttons()[2].click());
      expect(screen.answer).toHaveBeenCalledTimes(2);
      expect(container.textContent).toBe("Sent");
    } finally {
      vi.useRealTimers();
    }
  });

  it("points to the terminal when what the agent asks after an answer can't be read", async () => {
    vi.useFakeTimers();
    try {
      show(question);
      await act(async () => buttons()[4].click());
      show(null);
      act(() => vi.advanceTimersByTime(4900));
      expect(container.textContent).toBe("Sent");
      act(() => vi.advanceTimersByTime(100));
      expect(container.textContent).toMatch(/^Claude needs you.*Answer in terminal$/);
    } finally {
      vi.useRealTimers();
    }
  });

  describe("with several answers to pick", () => {
    const box = (key: string, label: string, selected: boolean) =>
      ({ key, label, description: "", selected, checked: false, typed: false }) as AgentDialog["options"][number];
    const many: AgentDialog = {
      question: "Which extras?",
      details: [],
      options: [box("1", "Gift cards", false), box("2", "Coupons", true)].map((o) => ({ ...o, description: "About it" })),
      submit: { key: "\t", label: "Submit", description: "", selected: false, typed: false },
    };
    const press = async (key: string, on: Element) => {
      await act(async () => {
        on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      });
    };

    it("shows which answer the keys are on, and ticks it with Space", async () => {
      show(many);
      const on = container.querySelectorAll("[data-highlighted]");
      expect([...on].map((el) => el.textContent)).toEqual(["2CouponsAbout it"]);
      await press(" ", container.querySelector("section")!);
      expect(screen.answer).toHaveBeenCalledWith("t", many, many.options[1]);
    });

    it("leaves Space on a focused button to the button", async () => {
      show(many);
      await press(" ", buttons()[1]);
      expect(screen.answer).not.toHaveBeenCalled();
    });

    it("keeps Submit in view under the answers that scroll", () => {
      show(many);
      expect(button("⇥Submit").parentElement!.className).toContain("sticky");
    });
  });
});
