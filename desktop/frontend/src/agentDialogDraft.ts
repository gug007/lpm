// Claude with unsent text in its message box keeps the box under what it asks, and
// takes no answer until the text is sent or put away: "Send or clear your message
// to answer · ctrl+s to stash". The box gives it back with the next message sent.
// What it can't draw over the box, a plan, it only says is there (agentDialogCover.ts).

import { ANY_RULE, isBlank, NAMED_RULE } from "./agentDialogBody";
import { rowWidth } from "./agentDialogWrap";

const HINT = /^\s*Send or clear your message/;
const WHOLE_HINT = /^Send or clear your message to answer(?: · \S+ to \S+)*$/;
// Cut short in a narrow pane, where it doesn't wrap.
const CUT_HINT = /^Send or clear your message\b.*…$/;
const BOX = /^[❯!](?:\s|$)/;

export const PUT_AWAY = "\x13";
const REDRAW_MS = 3_000;
// Claude draws the question before it listens for the answer: a key right after
// the redraw is lost.
const LISTENS_MS = 300;
const POLL_MS = 40;

// How far short of the edge the notices it draws there end.
const EDGE = 4;

const STASHED = /\bdraft stashed\s*$/;

/** What Claude says right over its message box, on the rows of `lines` from `from` on,
 *  whether it has a text put away, and the box's first row: null where the box isn't right
 *  under it. The notices it draws at the right edge there ("◐ medium · /effort", "draft
 *  stashed") aren't part of what it says. */
export function saidOverBox(
  lines: string[],
  from: number,
): { said: string[]; stashed: boolean; box: string } | null {
  const rows = lines.slice(from).filter((line) => !isBlank(line));
  const rule = rows.findIndex((line) => ANY_RULE.test(line) || NAMED_RULE.test(line));
  const box = rows[rule + 1] ?? "";
  if (rule < 0 || !BOX.test(box)) return null;
  const column = rows[0].search(/\S/);
  const notice = (line: string) => line.search(/\S/) > column && rowWidth(line) >= rowWidth(rows[rule]) - EDGE;
  const over = rows.slice(0, rule);
  return {
    said: over.filter((line) => !notice(line)),
    stashed: over.some((line) => notice(line) && STASHED.test(line)),
    box,
  };
}

/** The rows of what Claude asks over a box that holds text, or null where it
 *  doesn't. */
export function aboveDraft(lines: string[]): string[] | null {
  const hint = lines.findLastIndex((line) => HINT.test(line));
  const over = hint < 0 ? null : saidOverBox(lines, hint);
  if (!over) return null;
  // It wraps in a narrow pane.
  const said = over.said.map((line) => line.trim());
  const whole = WHOLE_HINT.test(said.join(" ")) || (said.length === 1 && CUT_HINT.test(said[0]));
  return whole ? lines.slice(0, hint) : null;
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
