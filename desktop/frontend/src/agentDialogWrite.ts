// An answer typed into a question's text box: sent only once the box shows it, as an
// agent that was busy reads the Enter with the words and leaves both in the box.

import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { CANCEL_HINT } from "./agentDialogBody";
import { boxToEmpty, inputWrites, packed } from "./agentDialogInput";
import { stillAnswers } from "./agentDialogTicks";
import { sleep, until } from "./conversation/agentScreen";

/** The terminal a question is on. */
export interface AskedIn {
  read: () => AgentDialog | null;
  rows: () => string[];
  type: (data: string) => Promise<void>;
  /** When it last drew something. */
  drewAt: () => number;
}

// Between the writes of one action, so the terminal reads each key apart.
const WRITE_GAP_MS = 60;
// For the box to show the words. Past it they go anyway: the paste is whole by then.
const SHOWS_MS = 1500;
// For a pick-many box to be ticked by them, before Submit is pressed.
const TICKS_MS = 800;
const OPENS_MS = 1500;
const EMPTIES_MS = 800;
// For the question to go once they are sent.
const GOES_MS = 800;
// The end of an answer, to look for on a screen it fills, whose question isn't all there to read.
const TAIL = 30;

export async function sendWrites(at: Pick<AskedIn, "type">, writes: string[], gap = WRITE_GAP_MS): Promise<void> {
  for (const [i, data] of writes.entries()) {
    if (i) await sleep(gap);
    await at.type(data);
  }
}

/** Whether `now` asks what `asked` did, whatever `key`'s own row says: a yes or no is
 *  named by the words in its box. */
function stillAsks(now: AgentDialog, asked: AgentDialog, key: string): boolean {
  const besides = (dialog: AgentDialog): AgentDialog => ({
    ...dialog,
    options: dialog.options.map((option) => (option.key === key ? { ...option, label: "", checked: undefined } : option)),
  });
  return stillAnswers(besides(now), besides(asked));
}

/** What `dialog` asks about: every command's prompt asks the same question. */
const about = ({ details, more = [] }: AgentDialog): string => packed([...details, ...more].join(""));

/** Whether `part` can be what shows of `whole` with its first rows gone. */
const isEndOf = (part: AgentDialog, whole: AgentDialog): boolean =>
  whole.question.endsWith(part.question) && about(whole).endsWith(about(part));

/** Whether `now` asks the question `asked` did, about the same thing. The words in its box
 *  push its first rows off the screen, or have Claude fold them away. */
const sameQuestion = (now: AgentDialog, asked: AgentDialog): boolean =>
  ((!!now.folded || now.question === asked.question) && isEndOf(now, asked)) || (!!asked.folded && isEndOf(asked, now));

/** `asked` with what was folded away of it as `now`, the same question, shows it. */
const unfolded = (asked: AgentDialog, now: AgentDialog): AgentDialog =>
  asked.folded && sameQuestion(now, asked)
    ? { ...asked, question: now.question, details: now.details, more: now.more, tabs: now.tabs }
    : asked;

/** What became of `text`, typed into `key`'s box. One that is shut, or empty in a question
 *  that reads otherwise, is the next one's: its question can be the same, and its rows say
 *  the words. */
function boxAt(
  at: AskedIn,
  asked: AgentDialog,
  key: string,
  text: string,
  now = at.read(),
): "holds" | "waits" | "gone" {
  const words = packed(text);
  const box = now?.options.find((option) => option.key === key);
  if (box?.amends) return "gone";
  if (now && box && stillAsks(now, asked, key)) {
    const holds = box.input ? packed(box.text) === words : packed(box.label + box.description).endsWith(words);
    return holds ? "holds" : "waits";
  }
  const another = (now && !sameQuestion(now, asked)) || box?.text === "";
  const rows = another ? [] : at.rows();
  const tail = words.slice(-TAIL);
  return tail && rows.some((row) => CANCEL_HINT.test(row)) && packed(rows.join("")).includes(tail) ? "holds" : "gone";
}

/** Leaves `text` in `option`'s box of `asked`, the question on screen, and sends it
 *  (inputWrites); `onSend` just before the key that does. */
export async function writeAnswer(
  at: AskedIn,
  asked: AgentDialog,
  option: AgentDialogOption,
  text: string,
  approve: boolean,
  onSend: () => void,
): Promise<"sent" | "changed"> {
  const held = asked.options.find((o) => o.key === option.key)?.text ?? option.text;
  let writes = inputWrites(asked, { ...option, text: held }, text, approve);
  const ticks = option.checked !== undefined;
  if (ticks || (!text.trim() && !approve)) {
    await sendWrites(at, writes);
    if (ticks) await until(() => boxAt(at, asked, option.key, text) !== "waits", TICKS_MS);
    return "sent";
  }
  const sends = writes.pop();
  if (!sends) return "changed";
  if (option.amends) {
    const words = writes.pop()!;
    await sendWrites(at, writes);
    const opened = () => {
      const now = at.read();
      return !!now && stillAsks(now, asked, option.key) && !now.options.find((o) => o.key === option.key)?.amends;
    };
    if (!(await until(opened, OPENS_MS))) return "changed";
    writes = [words];
  }
  await sendWrites(at, writes);
  const became = () => boxAt(at, asked, option.key, text);
  const shown = await until(() => {
    const now = at.read();
    return boxAt(at, asked, option.key, text, now) === "holds" && { now };
  }, SHOWS_MS);
  if (!shown && became() === "gone") return "changed";
  onSend();
  const sentAt = Date.now();
  await at.type(sends);
  if (!shown?.now) {
    await until(() => became() !== "holds", GOES_MS);
    return "sent";
  }
  // A second key would answer what comes after, which can ask the same thing and say the
  // words too, as in a command: only the very question they were typed in gets one, on a
  // terminal that drew since and so has read the first.
  const filled = JSON.stringify(shown.now);
  const went = await until(() => JSON.stringify(at.read()) !== filled, GOES_MS);
  if (!went && at.drewAt() > sentAt) await at.type(sends);
  return "sent";
}

/** Empties the box whose words would go along with `option`, picked in its place, and
 *  returns the question as it is then: null when it's no longer up. */
export async function emptyOwnAnswer(at: AskedIn, now: AgentDialog, option: AgentDialogOption): Promise<AgentDialog | null> {
  const box = boxToEmpty(now, option);
  if (!box) return now;
  await sendWrites(at, inputWrites(now, box, ""));
  const asks = () => {
    const after = at.read();
    return after && stillAsks(after, unfolded(now, after), box.key) ? after : null;
  };
  await until(() => !asks()?.options.find((o) => o.key === box.key)?.text, EMPTIES_MS);
  return asks();
}
