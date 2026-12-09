// An agent CLI's choice dialog — a permission prompt, an approval, a question
// form — read off the bottom of its terminal screen, so the sidebar can show it
// and answer it. Claude Code and Codex both draw a numbered list with a marker
// on the selected row, and both take the option's number as the answer — but
// beside a preview the number only moves to the option, and in a pick-many
// question it ticks the option's box (answerKeys). Some of Claude Code's
// dialogs (computer use, trusting a folder) draw no numbers: the arrow keys
// move the marker to the answer, and Enter picks it. A form of several questions
// adds tabs, a preview and a note (agentDialogForm.ts), and Claude Code's
// questions and plans a text box to answer in (agentDialogInput.ts).

import {
  ASK_TABS,
  chosenLabel,
  DOWN,
  FORM_TABS,
  readAskReview,
  readNote,
  readPreview,
  readReview,
  readTabs,
  UP,
  type AgentDialogTab,
} from "./agentDialogForm";
import {
  ANY_RULE,
  EDGE_SLACK,
  isBlank,
  MAX_BODY_LINES,
  readBody,
  SOLID_RULE,
  splitBody,
  splitTitled,
  TRANSCRIPT_LINE,
} from "./agentDialogBody";
import { arrowAnswer, cutChatRow, withChatRow, withInputs } from "./agentDialogInput";
import { readMcpForm, sameMcpForm, type McpForm } from "./agentDialogMcpForm";

export { refuses } from "./agentDialogBody";

export interface AgentDialogOption {
  /** The key that picks it: its number. */
  key: string;
  label: string;
  description: string;
  selected: boolean;
  /** Picking it doesn't answer: a text box, or "Chat about this". */
  typed: boolean;
  /** In a pick-many question, whether its box is ticked: its key toggles it. */
  checked?: boolean;
  /** In a form, the answer already given to this question. */
  chosen?: boolean;
  /** A text box: the answer is what's written in it (inputWrites). */
  input?: boolean;
  /** What the box holds now, written in the terminal ("" for nothing). */
  text?: string;
  /** Shift+Tab sends the box's text with a yes: a plan approved with feedback. */
  approves?: boolean;
  /** "Chat about this": ends the question, to talk it over in a message. */
  chat?: boolean;
  /** Drawn without a number, beside a preview: the arrow keys reach it. */
  unnumbered?: boolean;
  /** Tab opens a text box on it, to answer with words for the agent: a yes
   *  with what to do next, a no with what to do instead (amendBox). */
  amends?: boolean;
}

export interface AgentDialog {
  question: string;
  /** What the dialog is about — the command, the file, the reason — top first. */
  details: string[];
  /** The rest of what it is about, past `details`: the lines of a diff after
   *  its first, say, for a reader with room for them. */
  more?: string[];
  options: AgentDialogOption[];
  /** Claude Code draws a preview beside the options: a number only moves to
   *  its option, and Enter answers. */
  previews?: boolean;
  /** A pick-many question's way on, its "Submit" or "Next" row, taken with Tab. */
  submit?: AgentDialogOption;
  /** Drawn without numbers: each option's key is its place, and the arrow keys
   *  move the marker there before Enter. */
  unnumbered?: boolean;
  /** A form's tabs: its questions, then Submit. */
  tabs?: AgentDialogTab[];
  /** The preview beside the options, the highlighted option's: its rows. */
  preview?: string[];
  /** The note a preview's question takes with its answer ("" for none yet). */
  note?: string;
  /** An MCP server's form, in place of options. */
  mcpForm?: McpForm;
}

/** The key a pick-many question's `submit` types. */
export const SUBMIT_KEY = "\t";

const OPTION = /^(\s*)([❯›>▶]\s*)?(\d{1,2})\.\s+(\S.*?)\s*$/;
const TYPED = /^(?:type something\.?|chat about this)$/i;
const KEY_HINT = /\s\((?:[a-z]|esc|shift\+tab|tab)\)$/i;
// A pick-many question's box before each label: "[ ] Red", "[✔] Green".
const CHECKBOX = /^\[(.)\]\s+/;
const SUBMIT_ROW = /^\s*([❯›>▶]\s*)?(Submit|Next)\s*$/;
// A preview's box, drawn beside the options from option 1's row down.
const PREVIEW_TOP = /\s┌─+┐\s*$/;
const PREVIEW_BOTTOM = /\s└─+┘\s*$/;
const PREVIEW_EDGE = /\s+[┌│└].*$/;
// The row an agent takes messages on, in the first column: the text box of a
// dialog (Codex's notes) has the marker too, indented like the options.
const PROMPT_ROW = /^[❯›](?:\s|$)/;
// A dialog drawn without numbers: its highlighted row, and the hint under it.
const MARKED = /^(\s*[❯›▶]\s+)\S/;
const CONFIRM_HINT = /\benter to (?:confirm|select)\b/i;
// How far in from the screen's edge such a dialog may wrap its rows.
// The rule a named session's name is drawn in, under the dialog's hint.
export const NAMED_RULE = /^\s*[─━]{2,} \S.*? [─━]+\s*$/;
const MAX_FOOTER_LINES = 3;
// Under the "Ask" tabs the last option is the text box, whose text wraps over
// as many rows as it needs, down to this hint.
const ASK_HINT = /^\s*↑\/↓ to navigate · /;
const MAX_BOX_LINES = 20;
const SUBMIT_ANSWERS = /^submit answers$/i;

function lastOptionRow(lines: string[]): number {
  const hint = lines.findLast((line) => !isBlank(line));
  const most = hint && ASK_HINT.test(hint) ? MAX_BOX_LINES : MAX_FOOTER_LINES;
  let footer = 0;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (OPTION.test(lines[i])) return i;
    // A numbered message the user just sent reads like options, but has the
    // prompt below it.
    if (PROMPT_ROW.test(lines[i])) return -1;
    if (!isBlank(lines[i]) && !ANY_RULE.test(lines[i]) && ++footer > most) return -1;
  }
  return -1;
}

/** The row of option 1, walking up from the last option through the rows
 *  between them: descriptions, wrapped labels, rules and blank lines. */
function firstOptionRow(lines: string[], last: number): number {
  let expected = Number(OPTION.exec(lines[last])![3]);
  for (let i = last; i >= 0; i--) {
    const m = OPTION.exec(lines[i]);
    if (m) {
      if (Number(m[3]) !== expected) return -1;
      if (expected === 1) return i;
      expected--;
    } else if (
      !isBlank(lines[i]) &&
      !ANY_RULE.test(lines[i]) &&
      !/^\s{2,}\S/.test(lines[i]) &&
      !SUBMIT_ROW.test(lines[i])
    ) {
      return -1;
    }
  }
  return -1;
}

function readOptions(
  lines: string[],
  first: number,
  last: number,
  cols: number,
  ask: boolean,
): Pick<AgentDialog, "options" | "submit"> {
  const options: AgentDialogOption[] = [];
  const ruled: boolean[] = [];
  let rule = false;
  let submit: AgentDialogOption | undefined;
  let above = 0;
  let end = last;
  while (ask && end + 1 < lines.length && !isBlank(lines[end + 1])) end++;
  for (let i = first; i <= end; i++) {
    const line = lines[i];
    const width = line.trimEnd().length;
    const m = OPTION.exec(line);
    if (m) {
      options.push({ key: m[3], label: m[4], description: "", selected: !!m[2], typed: false });
      ruled.push(rule);
      rule = false;
      above = width;
      continue;
    }
    if (ANY_RULE.test(line)) rule = true;
    const option = options[options.length - 1];
    if (!option || isBlank(line) || ANY_RULE.test(line)) {
      above = 0;
      continue;
    }
    const row = SUBMIT_ROW.exec(line);
    if (row && CHECKBOX.test(option.label)) {
      submit = { key: SUBMIT_KEY, label: row[2], description: "", selected: !!row[1], typed: false };
      above = 0;
      continue;
    }
    const text = line.trim();
    if (!option.description && carriesOn(above, text, cols)) {
      // A row cut at the very edge broke a word; one cut short broke at a space.
      option.label += above >= cols - 1 ? text : ` ${text}`;
    } else {
      option.description = option.description ? `${option.description} ${text}` : text;
    }
    above = width;
  }
  const read = options.map((option) => {
    const { label, chosen } = chosenLabel(option.label.replace(KEY_HINT, ""));
    if (chosen) option.chosen = true;
    const box = CHECKBOX.exec(label);
    if (!box) return { ...option, label };
    return { ...option, label: label.slice(box[0].length), checked: box[1] !== " " };
  });
  return { options: withInputs(read, ruled, lines.slice(last + 1), ask), ...(submit && { submit }) };
}

/** The rows with the preview box beside the options cut away, and the notes
 *  row under it, with what the box and the notes row hold; null when no box
 *  starts on an option's row. */
function withoutPreview(lines: string[]): (Pick<AgentDialog, "preview" | "note"> & { rows: string[] }) | null {
  const bottom = lines.findLastIndex((line) => PREVIEW_BOTTOM.test(line));
  let top = bottom - 1;
  while (top >= 0 && !PREVIEW_TOP.test(lines[top])) top--;
  if (top < 0 || !OPTION.test(lines[top].replace(PREVIEW_EDGE, ""))) return null;
  const edge = lines[bottom].indexOf("└");
  const rows = lines.map((line, i) => {
    if (i >= top && i <= bottom) return line.replace(PREVIEW_EDGE, "");
    return i > bottom && line.search(/\S/) >= edge ? "" : line;
  });
  const note = readNote(lines, bottom + 1, edge);
  return { rows, preview: readPreview(lines, top, bottom), ...(note !== undefined && { note }) };
}

/** A form's row of tabs above the question, up to where the dialog starts. */
function tabsRow(lines: string[], first: number): string | undefined {
  for (let i = first - 1; i >= 0 && first - i <= MAX_BODY_LINES * 2; i--) {
    if (SOLID_RULE.test(lines[i]) || TRANSCRIPT_LINE.test(lines[i])) return undefined;
    if (FORM_TABS.test(lines[i])) return lines[i];
  }
  return undefined;
}

function readDialog(lines: string[], cols: number): AgentDialog | null {
  const last = lastOptionRow(lines);
  if (last < 0) return null;
  const first = firstOptionRow(lines, last);
  if (first < 0) return null;
  const row = tabsRow(lines, first);
  const ask = row !== undefined && ASK_TABS.test(row);
  const submits = ask && SUBMIT_ANSWERS.test(OPTION.exec(lines[first])![4]);
  const { options: read, submit } = readOptions(lines, first, last, cols, ask && !submits);
  const options = read.filter((option) => option.key.length === 1);
  if (options.length < 2 || !(options.some((option) => option.selected) || submit?.selected)) return null;
  const body = readBody(lines, first);
  const tabs = row === undefined ? undefined : readTabs(row);
  const review = submits ? readAskReview(body) : tabs && readReview(body);
  return {
    ...(review || splitBody(body, cols)),
    options,
    ...(submit && { submit }),
    ...(tabs && tabs.length > 1 && { tabs: review ? tabs.map((t, i) => ({ ...t, current: i === tabs.length - 1 })) : tabs }),
  };
}

/** Whether `text`, in a label's column under a row `above` wide, carries that
 *  label on: its first word wouldn't have fit up there, and it starts no new
 *  label, each of which starts with a capital. */
function carriesOn(above: number, text: string, cols: number): boolean {
  return above + 1 + text.split(/\s/, 1)[0].length > cols - EDGE_SLACK && !/^\p{Lu}/u.test(text);
}

/** A dialog drawn without numbers, over the hint that Enter confirms: the block
 *  of rows above the hint, one of them marked, each option's label starting in
 *  the column the marked row's does, where a label the CLI wrapped also carries
 *  on. Rows indented further describe the option above. */
function readUnnumbered(lines: string[], cols: number): AgentDialog | null {
  const hint = lines.findLastIndex((line) => !isBlank(line));
  if (hint < 0 || !CONFIRM_HINT.test(lines[hint])) return null;
  const end = lines.findLastIndex((line, i) => i < hint && !isBlank(line));
  if (end < 0) return null;
  let start = end;
  while (start > 0 && !isBlank(lines[start - 1])) start--;
  const block = lines.slice(start, end + 1);
  const marked = block.filter((line) => MARKED.test(line));
  if (block.length < 2 || marked.length !== 1) return null;
  const column = MARKED.exec(marked[0])![1].length;
  const options: AgentDialogOption[] = [];
  let above = 0;
  for (const line of block) {
    const mark = MARKED.exec(line);
    const indent = line.search(/\S/);
    const text = line.trim();
    const option = options[options.length - 1];
    if (mark ? mark[1].length !== column : indent < column) return null;
    if (!mark && indent > column) {
      if (!option) return null;
      option.description = option.description ? `${option.description} ${text}` : text;
    } else if (!mark && option && !option.description && carriesOn(above, text, cols)) {
      option.label += ` ${text}`;
    } else {
      const label = mark ? line.slice(column).trim() : text;
      options.push({ key: String(options.length + 1), label, description: "", selected: !!mark, typed: false });
    }
    above = line.trimEnd().length;
  }
  if (options.length < 2) return null;
  return {
    ...splitTitled(readBody(lines, start)),
    options: options.map((option) => {
      const label = option.label.replace(KEY_HINT, "");
      return { ...option, label, typed: TYPED.test(label) };
    }),
    unnumbered: true,
  };
}

/** The dialog at the bottom of `lines` (the screen's rows, top first), or null
 *  when the screen ends in anything else. `cols` is the screen's width; `faint`
 *  says whether a row is drawn faint. */
export function parseAgentDialog(lines: string[], cols: number, faint?: (line: string) => boolean): AgentDialog | null {
  const last = lines.findLastIndex((line) => !isBlank(line));
  return parseRows(last >= 0 && NAMED_RULE.test(lines[last]) ? lines.slice(0, last) : lines, cols, faint);
}

function parseRows(lines: string[], cols: number, faint?: (line: string) => boolean): AgentDialog | null {
  const mcpForm = readMcpForm(lines, faint);
  if (mcpForm) return { question: mcpForm.message, details: [], options: [], mcpForm };
  const chat = cutChatRow(lines);
  const ruled = chat && readNumbered(chat.rows, cols);
  if (ruled) return withChatRow(ruled, chat.selected);
  return readNumbered(lines, cols) ?? readUnnumbered(lines, cols);
}

function readNumbered(lines: string[], cols: number): AgentDialog | null {
  const cut = withoutPreview(lines);
  const dialog = cut && readDialog(cut.rows, cols);
  if (dialog) return { ...dialog, previews: true, preview: cut.preview, ...(cut.note !== undefined && { note: cut.note }) };
  return readDialog(lines, cols);
}

/** Whether picking `option` ticks or clears its box instead of answering. */
export function toggles(option: AgentDialogOption): boolean {
  return option.checked !== undefined && !option.typed;
}

/** The key shown on `option`: its number, or ⇥ for a pick-many question's way on. */
export function keyLabel(option: AgentDialogOption): string {
  return option.key === SUBMIT_KEY ? "⇥" : option.key;
}

/** What to type to pick `option` of `dialog`, as `dialog` shows on screen now:
 *  without numbers, the arrow keys from the highlighted option to it, and Enter
 *  — as also where a number can't pick, from a text box or to a row drawn
 *  without one (arrowAnswer). On a question of its own Tab only moves the
 *  highlight to Submit, which Enter then presses; on a form of several it goes
 *  straight on to the next question, where Enter would answer that one. */
export function answerKeys(dialog: AgentDialog, option: AgentDialogOption): string {
  if (dialog.unnumbered) {
    const at = dialog.options.findIndex((o) => o.selected);
    const steps = dialog.options.findIndex((o) => o.key === option.key) - at;
    return (steps < 0 ? UP : DOWN).repeat(Math.abs(steps)) + "\r";
  }
  const arrows = arrowAnswer(dialog, option);
  if (arrows !== null) return arrows;
  const enter = (dialog.previews && !option.typed) || (option.key === SUBMIT_KEY && !severalQuestions(dialog));
  return enter ? `${option.key}\r` : option.key;
}

// A form's tabs are its questions, then Submit; a question of its own has none,
// or its one beside Submit.
const severalQuestions = (dialog: AgentDialog) => (dialog.tabs?.length ?? 0) > 2;

const tabsText = (d: AgentDialog) => d.tabs?.map((t) => `${t.done ? "+" : "-"}${t.current ? "*" : ""}${t.label}`).join("\0");

/** Whether two reads show the same dialog: same question and choices, with
 *  the same boxes ticked, on the same tab of a form. */
// A form that says what's wrong after Accept is still to answer.
const formErrors = (dialog: AgentDialog) => dialog.mcpForm?.fields.map((field) => field.error ?? "").join("\n");

export function sameDialog(a: AgentDialog | null, b: AgentDialog | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.question === b.question &&
    a.details.join("\n") === b.details.join("\n") &&
    a.more?.join("\n") === b.more?.join("\n") &&
    sameMcpForm(a.mcpForm, b.mcpForm) &&
    formErrors(a) === formErrors(b) &&
    a.submit?.label === b.submit?.label &&
    tabsText(a) === tabsText(b) &&
    a.options.length === b.options.length &&
    a.options.every(
      (option, i) =>
        option.key === b.options[i].key &&
        option.label === b.options[i].label &&
        option.checked === b.options[i].checked,
    )
  );
}
