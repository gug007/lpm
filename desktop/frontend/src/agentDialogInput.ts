// The rows of Claude Code's dialogs that aren't a plain answer: a text box,
// whose answer is what's written in it (a question's "Type something.", a
// plan's "Tell Claude what to change"), and "Chat about this", which ends the
// question to talk it over in a message. Text typed into a box shows in place
// of its label, so a box is also known by where it sits: over "Chat about
// this", past the rule, last under the "Ask" tabs, or over the hint that
// Shift+Tab approves a plan with it.
// A permission prompt's yes and no open a box on Tab, to answer with words for
// the agent.

import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { ANY_RULE, CANCEL_HINT, isBlank, refuses } from "./agentDialogBody";
import { DOWN, UP } from "./agentDialogForm";
import { shutLineBreak } from "./lineBreakKey";

const PLACEHOLDER = /^(?:type something(?: else)?\.?|tell \S+ what to change|yes, and tell \S+ what to do next)$/i;
const SOMETHING_ELSE = /^type something else\.?$/i;
const CHAT = /^chat about this$/i;
const APPROVE_HINT = /^\s*shift\+tab to approve with this feedback\s*$/i;
// Beside a preview, "Chat about this" is drawn past a rule without a number.
const CHAT_ROW = /^(\s*[❯›▶]\s*|\s*)chat about this\s*$/i;
export const AMEND_HINT = /\btab to amend\b/i;
// What the hint says while one of those boxes is open.
const OPEN_HINT = /^\s*(?:ctrl\+x ctrl\+k twice to stop background agents · )?esc to cancel\s*$/i;
// The no's box, open: Codex draws a plain answer with these words.
const AMENDED_NO = /^no, and tell \S+ what to do differently$/i;
// Either box Tab opens on an answer.
export const AMENDED = /^(?:yes|no), and tell \S+ what to do /i;
const OWN_ANSWER = "Type something.";
const PLAN_CHANGE = "Tell Claude what to change";
const CHAT_LABEL = "Chat about this";
const CLEAR_LINE = "\x15";
// Pasted, a picture's path goes as the picture, and its words are gone from the box.
const PICTURE = /^['"]?(?:[~/]|[a-z]:[\\/]|\\\\)[^\r]*\.(?:png|jpe?g|gif|webp)['"]?$/i;
// Claude takes a longer run of keys for pasted text.
const CLEARS_AT_ONCE = 16;
const MAX_CLEARS = 96;
export const SHIFT_TAB = "\x1b[Z";
/** The key a pick-many question's `submit` types. */
export const SUBMIT_KEY = "\t";
const TAB = "\t";

/** `options`, read top down (`ruled`: which had a rule drawn above them), with
 *  their text boxes and "Chat about this" marked. A box holding text is named
 *  by what it is, and holds the text. `below` is the rows under the last. Where
 *  its hint offers Tab to amend, the first yes and the no are marked `amends`;
 *  where it doesn't, such a box may be open, and its words its row's label.
 *  Under the "Ask" tabs (`ask`) the last is a box, unless more follow it that
 *  the screen has no room for (`goesOn`). */
export function withInputs(
  options: AgentDialogOption[],
  ruled: boolean[],
  below: string[],
  ask = false,
  goesOn = false,
): AgentDialogOption[] {
  const plan = below.slice(0, 4).some((row) => APPROVE_HINT.test(row));
  const amend = below.slice(0, 4).some((row) => AMEND_HINT.test(row));
  const open = !amend && below.slice(0, 4).some((row) => OPEN_HINT.test(row));
  const yes = options.findIndex((option) => !refuses(option));
  return options.map((option, i) => {
    const next = options[i + 1];
    if (CHAT.test(option.label) && !(ask && (next || goesOn))) return { ...option, typed: true, chat: true };
    const own = next ? ruled[i + 1] && CHAT.test(next.label) : ask && !goesOn;
    // Under the "Ask" tabs a box is drawn last: "Type something" above it is an answer.
    const placeholder = (PLACEHOLDER.test(option.label) && (own || !ask)) || ((amend || open) && AMENDED_NO.test(option.label));
    const approves = plan && i === options.length - 1;
    if (!placeholder && !own && !approves) {
      const amends = amend && (i === yes || refuses(option));
      return { ...option, typed: false, ...(amends && { amends: true }), ...(open && option.selected && { unnumbered: true }) };
    }
    const named = placeholder && !SOMETHING_ELSE.test(option.label);
    return {
      ...option,
      label: named ? option.label : approves ? PLAN_CHANGE : OWN_ANSWER,
      ...(own && { description: "" }),
      typed: true,
      input: true,
      text: placeholder ? "" : own && option.description ? `${option.label} ${option.description}` : option.label,
      ...(approves && { approves: true }),
    };
  });
}

/** The rows with a preview's numberless "Chat about this" blanked out, and
 *  whether it is highlighted; null when the screen ends in no such row. */
export function cutChatRow(lines: string[]): { rows: string[]; selected: boolean } | null {
  const hint = lines.findLastIndex((line) => !isBlank(line));
  if (hint < 0 || !CANCEL_HINT.test(lines[hint])) return null;
  const at = lines.findLastIndex((line, i) => i < hint && !isBlank(line));
  const row = at >= 0 ? CHAT_ROW.exec(lines[at]) : null;
  const rule = lines.findLastIndex((line, i) => i < at && !isBlank(line));
  if (!row || rule < 0 || !ANY_RULE.test(lines[rule])) return null;
  return { rows: lines.map((line, i) => (i === at ? "" : line)), selected: !!row[1].trim() };
}

/** `dialog` with the numberless "Chat about this" under it, keyed after its
 *  last option. While it's highlighted the options keep their marker, on the
 *  one the preview shows, but Enter picks it. */
export function withChatRow(dialog: AgentDialog, selected: boolean): AgentDialog {
  if (dialog.options.some((option) => option.chat) || dialog.options.length >= 9) return dialog;
  const options = selected ? dialog.options.map((option) => ({ ...option, selected: false })) : dialog.options;
  const chat: AgentDialogOption = {
    key: String(options.length + 1),
    label: CHAT_LABEL,
    description: "",
    selected,
    typed: true,
    chat: true,
    unnumbered: true,
  };
  return { ...dialog, options: [...options, chat] };
}

/** The rows the arrow keys move through, top down: a pick-many question's
 *  Submit row sits under its boxes. */
export function arrowRows(dialog: AgentDialog): AgentDialogOption[] {
  if (!dialog.submit) return dialog.options;
  const boxes = dialog.options.findIndex((option) => option.checked === undefined);
  const end = boxes < 0 ? dialog.options.length : boxes;
  return [...dialog.options.slice(0, end), dialog.submit, ...dialog.options.slice(end)];
}

/** The arrow keys from the highlighted row to `option`'s, or null when the
 *  screen shows none highlighted. */
export function arrowsTo(dialog: AgentDialog, option: AgentDialogOption): string | null {
  const list = arrowRows(dialog);
  const from = list.findIndex((o) => o.selected);
  const to = list.findIndex((o) => o.key === option.key);
  if (from < 0 || to < 0) return null;
  return (to < from ? UP : DOWN).repeat(Math.abs(to - from));
}

/** Whether a number key wouldn't pick from where the highlight is: a text box,
 *  or a yes or no with one open, takes it as text, and a preview's "Chat about
 *  this" and a pick-many question's Submit ignore it. */
export function offNumbers(dialog: AgentDialog): boolean {
  return !!dialog.submit?.selected || dialog.options.some((option) => option.selected && (option.input || option.unnumbered));
}

/** What to type to pick `option` where a number can't: the arrow keys to it and
 *  Enter, or for a text box only the arrows, which put the cursor in it. Null
 *  when a number can. */
export function arrowAnswer(dialog: AgentDialog, option: AgentDialogOption): string | null {
  if (option.input) return arrowsTo(dialog, option);
  if (option.key === SUBMIT_KEY && dialog.submit?.selected) return "\r";
  if (!option.unnumbered && !offNumbers(dialog)) return null;
  const arrows = arrowsTo(dialog, option);
  return arrows === null ? null : `${arrows}\r`;
}

/** The writes that empty a box holding `held`. Each key clears one row, then the
 *  break before it, and an empty box ignores it: enough go for a row a word, and
 *  more where a long one is cut across rows. */
function clears(held: string): string[] {
  const rows = held.split(/\s+/).length + Math.floor(held.length / 30);
  const keys = CLEAR_LINE.repeat(Math.min(2 * rows - 1, MAX_CLEARS));
  return keys.match(new RegExp(`.{1,${CLEARS_AT_ONCE}}`, "g")) ?? [];
}

/** `text` as a box takes it: in one paste, where a line break typed would send the
 *  first line, and words an agent was too busy to read would run into the keys
 *  before and after them. Empty lines go, as the box's rows end at one for the
 *  parser. */
function typedIn(text: string): string {
  const lines = text
    .replaceAll("\x1b", "")
    .split(/\r\n?|\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const kept = shutLineBreak(lines.join("\r"));
  return !kept || PICTURE.test(kept) ? kept : `\x1b[200~${kept}\x1b[201~`;
}

/** The writes that leave `text` as the answer in `option`'s box: move there,
 *  clear what it held, type, then send it with Enter, or with Shift+Tab to
 *  approve a plan with it. A pick-many box is ticked by its text and waits for
 *  Submit. A row Tab amends opens its box with Tab instead, and takes nothing
 *  without text or where the screen shows no row highlighted. Each is its own
 *  write, as a key the terminal reads apart. */
export function inputWrites(dialog: AgentDialog, option: AgentDialogOption, text: string, approve = false): string[] {
  const answer = typedIn(text);
  if (option.amends) {
    const arrows = arrowsTo(dialog, option);
    return arrows === null || !answer ? [] : [arrows, TAB, answer, "\r"].filter(Boolean);
  }
  const writes = [arrowsTo(dialog, option) ?? option.key, ...clears(option.text ?? ""), answer].filter(Boolean);
  if (approve && option.approves) writes.push(SHIFT_TAB);
  else if (option.checked === undefined && answer) writes.push("\r");
  return writes;
}

/** What `text` says whatever rows it's drawn over, without what can't be seen in it. */
export const packed = (text = ""): string => text.replace(/[\s\p{Cf}\uFE0F]+/gu, "");

/** The box of `dialog` whose words Claude would send along with `option`, a listed
 *  answer picked in its place; undefined where a pick leaves them out or is meant
 *  to go with them. */
export function boxToEmpty(dialog: AgentDialog, option: AgentDialogOption): AgentDialogOption | undefined {
  if (option.typed || option.checked !== undefined || dialog.submit) return undefined;
  return dialog.options.find((o) => o.input && o.text);
}

/** The box of `dialog`, a question on screen, that a message sent while it
 *  waits answers: the highlighted one, else the first; null when it has none. */
export function answerBox(dialog: AgentDialog | null): AgentDialogOption | null {
  const boxes = dialog?.options.filter((option) => option.input) ?? [];
  return boxes.find((option) => option.selected) ?? boxes[0] ?? null;
}

/** The box Tab opens on `option`, a row that `amends`: picked, it answers with
 *  the option and what's written in it. */
export function amendBox(option: AgentDialogOption, agent: string): AgentDialogOption {
  const label = refuses(option)
    ? `No, and tell ${agent} what to do differently`
    : `Yes, and tell ${agent} what to do next`;
  return { ...option, label, description: "", typed: true, input: true, text: "" };
}
