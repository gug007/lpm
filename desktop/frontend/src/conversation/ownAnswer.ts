import type { AgentDialog } from "../agentDialog";
import { packed } from "../agentDialogInput";
import { sameForm } from "../agentDialogScreen";
import { hasComposerText, insertComposerText, type ComposerHistoryEntry } from "../store/composerDrafts";
import { takeBack } from "./takeBack";

interface OwnAnswer {
  dialog: AgentDialog;
  /** The answer as the message box held it. */
  written: ComposerHistoryEntry;
  /** What was typed into the question: a picture goes as its file's path. */
  typed: string;
  historyKey: string;
}

// Of the questions a terminal's agent asks now, in the order they were answered.
const given = new Map<string, OwnAnswer[]>();

/** An answer in the user's own words went from the message box into a question
 *  on `terminalId` that still waits: in a form, or with more to pick. */
export function noteOwnAnswer(terminalId: string, answer: OwnAnswer): void {
  const { question } = answer.dialog;
  // Those of a form before it were sent with it.
  const others = given.get(terminalId)?.filter((a) => a.dialog.question !== question && sameForm(a.dialog, answer.dialog)) ?? [];
  given.set(terminalId, answer.typed ? [...others, answer] : others);
}

/** `held`, what a question's box shows, as it was written: the screen's rows
 *  don't tell a line's end from a wrap. */
export function asWritten(terminalId: string, held: string): ComposerHistoryEntry {
  const answer = given.get(terminalId)?.findLast(({ typed }) => packed(typed) === packed(held));
  return answer?.written ?? { text: held, images: {} };
}

/** Claude puts the answers in the user's own words back in its input box when
 *  their questions, `dialog`'s, are cancelled, behind the chat, where the next message would
 *  be added to them. They come out of there and go in the message box, unless
 *  something else is written in it by now. False when none were given. */
export function handBackOwnAnswer(terminalId: string, dialog?: AgentDialog): boolean {
  const answers = given
    .get(terminalId)
    ?.filter((answer) => !dialog || sameForm(answer.dialog, dialog) || answer.dialog.question === dialog.question);
  given.delete(terminalId);
  if (!answers?.length) return false;
  void takeBack(
    terminalId,
    answers.map((answer) => ({ ...answer, text: answer.typed })),
  ).then((back) => {
    if (!back || hasComposerText(terminalId, back.historyKey)) return;
    for (const { historyKey, written } of answers) {
      insertComposerText(terminalId, historyKey, written.text, true, written.images);
    }
  });
  return true;
}

/** The questions were answered, or the message box is gone. */
export function forgetOwnAnswers(terminalId: string): void {
  given.delete(terminalId);
}
