// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AgentDialog } from "../../agentDialog";
import type { ProposalState } from "../../conversation/proposal";
import { useAskAnswer } from "../../store/askAnswer";
import { focusComposer } from "../../store/composerDrafts";
import { ConversationProposalDocument } from "./ConversationProposalDocument";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

const screen = vi.hoisted(() => ({ dialog: null as AgentDialog | null, answer: vi.fn(async () => "sent" as "sent" | "changed"), write: vi.fn(async () => "sent" as const) }));
vi.mock("../../agentDialogScreen", () => ({
  useAgentDialog: () => screen.dialog,
  answerAgentDialog: screen.answer,
  writeAgentDialog: screen.write,
}));
vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../../store/composerDrafts", () => ({ focusComposer: vi.fn(() => true) }));

const scope = { session: { provider: "claude", sessionId: "s" }, projectName: "app", terminalId: "t" } as unknown as ConversationScope;
const option = (key: string, label: string) => ({ key, label, description: "", selected: key === "1", typed: false });
const plan: AgentDialog = {
  question: "Would you like to proceed?",
  details: [],
  options: [
    option("1", "Yes, and use auto mode"),
    option("2", "Yes, manually approve edits"),
    { ...option("3", "Tell Claude what to change"), typed: true, input: true, text: "", approves: true },
  ],
};

let host: HTMLDivElement;
let root: Root;
const onClose = vi.fn();
const footer = () => document.querySelector("footer");
const button = (text: string) => [...document.querySelectorAll("footer button")].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  screen.dialog = plan;
  screen.answer.mockClear().mockResolvedValue("sent");
  onClose.mockClear();
  useAskAnswer.setState({ targets: {}, sent: {} });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (state: ProposalState = "waiting") =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationProposalDocument plan={"# Ship it\n\n1. Build"} state={state} onClose={onClose} />
      </ConversationScopeContext.Provider>,
    ),
  );

it("answers the agent from the plan's page and closes it", async () => {
  show();
  expect(footer()?.textContent).toBe("Would you like to proceed?1Yes, and use auto mode2Yes, manually approve edits3Tell Claude what to change");
  await act(async () => button("manually").click());
  expect(screen.answer).toHaveBeenCalledWith("t", plan, plan.options[1]);
  expect(useAskAnswer.getState().sent.t?.option.key).toBe("2");
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("takes the number keys, as the card does", async () => {
  show();
  await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true, cancelable: true })));
  expect(screen.answer).toHaveBeenCalledWith("t", plan, plan.options[0]);
});

it("goes to the message box for what to change", async () => {
  show();
  await act(async () => button("Tell Claude").click());
  expect(useAskAnswer.getState().targets.t?.option.key).toBe("3");
  expect(focusComposer).toHaveBeenCalledWith("t");
  expect(screen.answer).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("takes what to change on the page itself with no message box to write in", async () => {
  vi.mocked(focusComposer).mockReturnValueOnce(false);
  show();
  await act(async () => button("Tell Claude").click());
  expect(onClose).not.toHaveBeenCalled();
  const field = document.querySelector<HTMLInputElement>("footer input")!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Keep the old total 1");
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "1", bubbles: true, cancelable: true }));
  });
  expect(screen.answer).not.toHaveBeenCalled();
  await act(async () => void field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
  expect(screen.write).toHaveBeenCalledWith("t", plan, plan.options[2], "Keep the old total 1", false);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("stays open when the question changed", async () => {
  screen.answer.mockResolvedValue("changed");
  show();
  await act(async () => button("auto mode").click());
  expect(footer()?.textContent).toContain("The question changed on screen. Look again.");
  expect(onClose).not.toHaveBeenCalled();
});

it("has no answers once the plan is answered, or for another question", () => {
  show("approved");
  expect(footer()).toBeNull();
  screen.dialog = { ...plan, question: "Do you want to proceed?", options: plan.options.slice(0, 2) };
  show();
  expect(footer()).toBeNull();
});
