// Your review of a pull request, as pr_review_submit.rs sends it.
import { commentLines, type ReviewComment } from "./reviewComments";

export type PullVerdict = "comment" | "approve" | "changes";

export interface PullLineNote {
  path: string;
  line: number;
  startLine?: number;
  side: "LEFT" | "RIGHT";
  body: string;
}

export const PULL_VERDICTS: { id: PullVerdict; label: string; detail: string; placeholder: string }[] = [
  { id: "comment", label: "Comment", detail: "Say something without a verdict", placeholder: "Leave a comment" },
  { id: "approve", label: "Approve", detail: "Ready to merge", placeholder: "Leave a comment (optional)" },
  {
    id: "changes",
    label: "Request changes",
    detail: "Needs work before it merges",
    placeholder: "What needs to change?",
  },
];

const NOTES = "pull:";

/** Where the notes on a pull request's lines are kept among the line comments. */
export const pullNotesKey = (root: string, number: number) => `${NOTES}${root}#${number}`;

/** Whether line comments kept under `key` go to GitHub with a review, rather
 *  than to an agent. */
export const isPullNotes = (key: string) => key.startsWith(NOTES);

export function lineNotes(comments: readonly ReviewComment[]): PullLineNote[] {
  return comments.flatMap(({ path, line, endLine, side, body }) => {
    if (line === undefined) return [];
    const at = side === "old" ? ("LEFT" as const) : ("RIGHT" as const);
    return [endLine && endLine > line ? { path, line: endLine, startLine: line, side: at, body } : { path, line, side: at, body }];
  });
}

/** What GitHub still wants before it takes the review; "" when it's ready. */
export function reviewMissing(verdict: PullVerdict, body: string, notes: number): string {
  if (verdict === "changes" && !body.trim()) return "Say what needs to change.";
  if (verdict === "comment" && !body.trim() && notes === 0) return "Write a comment or leave a note on a line.";
  return "";
}

/** A note whose lines are gone, as words for the review's message. */
export function noteInMessage(note: ReviewComment): string {
  return `\`${note.path}\` ${commentLines(note)}: ${note.body.trim()}`;
}
