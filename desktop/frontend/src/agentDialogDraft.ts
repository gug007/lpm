// Claude with unsent text in its message box keeps the box under what it asks, and
// takes no answer until the text is sent or put away: "Send or clear your message
// to answer · ctrl+s to stash". The box gives it back with the next message sent.

import { ANY_RULE, isBlank } from "./agentDialogBody";

const HINT = /^\s*Send or clear your message/;
const WHOLE_HINT = /^Send or clear your message to answer(?: · \S+ to \S+)?$/;
const BOX = /^[❯!](?:\s|$)/;

export const PUT_AWAY = "\x13";
const REDRAW_MS = 3_000;
// Claude draws the question before it listens for the answer: a key right after
// the redraw is lost.
const LISTENS_MS = 300;
const POLL_MS = 40;

/** The rows of what Claude asks over a box that holds text, or null where it
 *  doesn't. */
export function aboveDraft(lines: string[]): string[] | null {
  const hint = lines.findLastIndex((line) => HINT.test(line));
  if (hint < 0) return null;
  const rows = lines.slice(hint).filter((line) => !isBlank(line));
  const rule = rows.findIndex((line) => ANY_RULE.test(line));
  if (rule < 0 || !BOX.test(rows[rule + 1] ?? "")) return null;
  // It wraps in a narrow pane.
  const whole = rows.slice(0, rule).map((line) => line.trim()).join(" ");
  return WHOLE_HINT.test(whole) ? lines.slice(0, hint) : null;
}

const FIRST_CHOICE = /^(\s*) {2}(1\. )/;

/** `aboveDraft` with the first choice highlighted, as Claude draws them once the
 *  text is away: until then it highlights none. */
export function askedOverDraft(lines: string[]): string[] | null {
  const rows = aboveDraft(lines);
  const first = rows?.findLastIndex((line) => FIRST_CHOICE.test(line));
  return rows && rows.map((line, i) => (i === first ? line.replace(FIRST_CHOICE, "$1❯ $2") : line));
}

const underWay = new Map<string, Promise<boolean>>();

export const puttingAway = (terminalId: string): boolean => underWay.has(terminalId);

/** Puts away the text that keeps `terminalId`'s question from taking an answer,
 *  until the screen `asks` it again: Claude clears it first. False when it still
 *  doesn't take one. */
export function putDraftAway(
  terminalId: string,
  rows: () => string[],
  asks: () => boolean,
  press: (key: string) => Promise<void>,
): Promise<boolean> {
  const running = underWay.get(terminalId);
  if (running) return running;
  if (!aboveDraft(rows())) return Promise.resolve(true);
  const away = (async () => {
    await press(PUT_AWAY);
    for (const from = performance.now(); performance.now() - from < REDRAW_MS; ) {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      if (aboveDraft(rows()) || !asks()) continue;
      await new Promise((resolve) => setTimeout(resolve, LISTENS_MS));
      return true;
    }
    return false;
  })().finally(() => underWay.delete(terminalId));
  underWay.set(terminalId, away);
  return away;
}
