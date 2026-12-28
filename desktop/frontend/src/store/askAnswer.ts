import { create } from "zustand";
import { refuses, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { focusComposer } from "./composerDrafts";

// The question a terminal's message box is writing an answer for. Picking a
// text box in the chat's question card ("Something else", a plan's "Tell
// Claude what to change") moves the writing to the box, where pictures and
// earlier messages go in as they do in any message. It lasts until the answer
// is sent or put away, or the question leaves the screen.
export interface AskAnswerTarget {
  dialog: AgentDialog;
  option: AgentDialogOption;
}

interface AskAnswerStore {
  targets: Record<string, AskAnswerTarget>;
  /** The last answer each message box sent. */
  sent: Record<string, AskAnswerTarget>;
  set: (terminalId: string, target: AskAnswerTarget | null) => void;
}

export const useAskAnswer = create<AskAnswerStore>((set) => ({
  targets: {},
  sent: {},
  set: (terminalId, target) =>
    set((s) => {
      if ((s.targets[terminalId] ?? null) === target) return s;
      const next = { ...s.targets };
      if (target) next[terminalId] = target;
      else delete next[terminalId];
      return { targets: next };
    }),
}));

/** What the question asks, in a line: its question, or without one the last of
 *  the words the card shows in its place. */
export function askAnswerAbout(dialog: AgentDialog): string {
  if (dialog.question.trim()) return dialog.question.trim();
  return dialog.details.map((line) => line.trim()).filter(Boolean).at(-1) ?? "";
}

/** What an answer written for `option` is, as the message box and the card name it. */
export function askAnswerWhat(option: AgentDialogOption): string {
  if (option.approves) return "What to change";
  if (option.amends) return refuses(option) ? "What to do instead" : "What to do next";
  return option.checked !== undefined ? "Your own choice" : "Your answer";
}

/** What the box says while an answer to `option` is written in it. */
export function askAnswerPlaceholder(agent: string | null | undefined, option: AgentDialogOption): string {
  const who = agent || "the agent";
  if (option.approves) return `Tell ${who} what to change…`;
  if (option.amends) return refuses(option) ? `Tell ${who} what to do instead…` : `Tell ${who} what to do next…`;
  if (option.checked !== undefined && option.text) return "Send it empty to remove your choice…";
  return option.checked !== undefined ? "Add your own choice…" : "Type your own answer…";
}

export function clearAskAnswer(terminalId: string): void {
  useAskAnswer.getState().set(terminalId, null);
}

/** The message box's answer went into the question it was for. */
export function settleAskAnswer(terminalId: string, target: AskAnswerTarget): void {
  clearAskAnswer(terminalId);
  useAskAnswer.setState((s) => ({ sent: { ...s.sent, [terminalId]: target } }));
}

/** The terminal's message box is gone. */
export function dropAskAnswer(terminalId: string): void {
  clearAskAnswer(terminalId);
  useAskAnswer.setState((s) => {
    const { [terminalId]: gone, ...sent } = s.sent;
    return gone ? { sent } : s;
  });
}

/** Writes the answer to `option` of `dialog` in the terminal's message box;
 *  false, and nothing changed, when the box isn't there to take it. */
export function answerInComposer(terminalId: string, dialog: AgentDialog, option: AgentDialogOption): boolean {
  useAskAnswer.getState().set(terminalId, { dialog, option });
  if (focusComposer(terminalId)) return true;
  clearAskAnswer(terminalId);
  return false;
}
