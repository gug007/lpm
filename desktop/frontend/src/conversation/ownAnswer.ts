import { hasComposerText, insertComposerText, type ComposerHistoryEntry } from "../store/composerDrafts";
import { takeBack } from "./takeBack";

interface OwnAnswer {
  question: string;
  /** The answer as the message box held it. */
  written: ComposerHistoryEntry;
  /** What was typed into the question: a picture goes as its file's path. */
  typed: string;
  historyKey: string;
}

// Of the questions a terminal's agent asks now, in the order they were answered.
const given = new Map<string, OwnAnswer[]>();

const packed = (text: string) => text.replace(/\s+/g, "");

/** An answer in the user's own words went from the message box into a question
 *  on `terminalId` that still waits: in a form, or with more to pick. */
export function noteOwnAnswer(terminalId: string, answer: OwnAnswer): void {
  const others = given.get(terminalId)?.filter(({ question }) => question !== answer.question) ?? [];
  given.set(terminalId, [...others, answer]);
}

/** `held`, what a question's box shows, as it was written: the screen's rows
 *  don't tell a line's end from a wrap. */
export function asWritten(terminalId: string, held: string): ComposerHistoryEntry {
  const answer = given.get(terminalId)?.findLast(({ typed }) => packed(typed) === packed(held));
  return answer?.written ?? { text: held, images: {} };
}

/** Claude puts the answers in the user's own words back in its input box when
 *  their questions are cancelled, behind the chat, where the next message would
 *  be added to them. They come out of there and go in the message box, unless
 *  something else is written in it by now. False when none were given. */
export function handBackOwnAnswer(terminalId: string): boolean {
  const answers = given.get(terminalId);
  if (!answers) return false;
  given.delete(terminalId);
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
