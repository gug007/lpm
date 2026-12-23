import { askedSteps, askTitle, waitingStep } from "./ask";
import { closingQuestion } from "./closingQuestion";
import { plainText } from "./plainText";
import type { ConversationItem } from "./types";

export interface WaitingOn {
  question: string;
  /** What it's about: the command it wants to run. */
  detail?: string;
  /** Its last reply already ends on it. */
  closing?: boolean;
}

/** What a waiting agent wants to know, as far as its chat says: the question it
 *  put, the step it needs approved, or the question its reply ends on. */
export function waitingOn(items: ConversationItem[], agent: string): WaitingOn | null {
  const asking = askedSteps(items).find((step) => step.verb === "Asking" && step.subject);
  if (asking?.subject) return { question: asking.subject };
  const step = waitingStep(items);
  const question = askTitle(agent, step);
  if (question) return { question, detail: step?.what === "run" ? (step.command ?? step.subject) : undefined };
  const reply = items.findLast((item) => item.kind === "text" || item.kind === "prompt");
  const closing = reply?.kind === "text" ? closingQuestion(reply.text) : null;
  return closing && { question: plainText(closing.question), closing: true };
}
