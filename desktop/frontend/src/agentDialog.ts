// An agent CLI's choice dialog — a permission prompt, an approval, a question
// form — read off the bottom of its terminal screen, so the sidebar can show it
// and answer it. Claude Code and Codex both draw a numbered list with a marker
// on the selected row, and both take the option's number as the answer — but
// beside a preview the number only moves to the option, and in a pick-many
// question it ticks the option's box (answerKeys). Some of Claude Code's
// dialogs (computer use, trusting a folder) draw no numbers
// (agentDialogUnnumbered.ts). A form of several questions
// adds tabs, a preview and a note (agentDialogForm.ts), and Claude Code's
// questions and plans a text box to answer in (agentDialogInput.ts).

import {
  ASK_TABS,
  FORM_TABS,
  readAskReview,
  readNote,
  readPreview,
  readReview,
  readTabs,
  wrappedTabs,
  type AgentDialogTab,
} from "./agentDialogForm";
import {
  isBlank,
  NAMED_RULE,
  placeInLine,
  readBody,
  readRemarks,
  SOLID_RULE,
  splitAsked,
  splitBody,
  TRANSCRIPT_LINE,
} from "./agentDialogBody";
import { askedOverDraft } from "./agentDialogDraft";
import { asksUnderHint, cutFold, cutUnlisted, type Lacks } from "./agentDialogFold";
import { arrowAnswer, cutChatRow, SUBMIT_KEY, withChatRow } from "./agentDialogInput";
import { readMcpForm, sameMcpForm, type McpForm } from "./agentDialogMcpForm";
import { CHECKBOX, firstOptionRow, lastOptionRow, OPTION, PROMPT_ROW, readOptions } from "./agentDialogOptions";
import { readUnnumbered, unnumberedKeys } from "./agentDialogUnnumbered";
import type { Ink } from "./agentDialogWrap";

export { NAMED_RULE, refuses } from "./agentDialogBody";
export { SUBMIT_KEY } from "./agentDialogInput";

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
  /** Drawn without a number beside a preview, or with a box that may be open on
   *  it and would take one as text: only the arrow keys reach it, or leave it. */
  unnumbered?: boolean;
  /** Tab opens a text box on it, to answer with words for the agent: a yes
   *  with what to do next, a no with what to do instead (amendBox). */
  amends?: boolean;
  /** The key that answers with it, of a notice that only names its keys. */
  press?: string;
}

export interface AgentDialog {
  question: string;
  /** What the dialog is about — the command, the file, the reason — top first. */
  details: string[];
  /** The rest of what it is about, past `details`: the lines of a diff after
   *  its first, say, for a reader with room for them. */
  more?: string[];
  /** What Claude says about the call under its last dashed rule, above the
   *  question (a command's warning, an MCP tool's description), for a card that
   *  shows the call itself in place of `details`. */
  remarks?: string[];
  /** Which of the prompts waiting it is, when there are several: "1 of 3". */
  place?: string;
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
  /** What the agent has to say before it goes on, rather than a question about
   *  a call it waits on. */
  notice?: boolean;
  /** An MCP server's form, in place of options. */
  mcpForm?: McpForm;
  /** How many rows of its top Claude folded away, as the screen can't hold it
   *  whole (unfoldDialog.ts makes room). */
  folded?: number;
  /** How many answers Claude left out for the same reason. */
  unlisted?: number;
  /** Words were typed in it, and it takes no Enter until an arrow key moves the
   *  highlight (agentDialogUnnumbered.ts). */
  stalled?: boolean;
}

// A preview's box, drawn beside the options from option 1's row down.
const PREVIEW_TOP = /\s┌─+┐\s*$/;
const PREVIEW_BOTTOM = /\s└─+┘\s*$/;
const PREVIEW_EDGE = /\s+[┌│└].*$/;
const SUBMIT_ANSWERS = /^submit answers$/i;
const CANCEL = /^cancel$/i;

// The keys a panel of Codex's says it takes, on its last rows.
const PANEL_KEYS = /\b(?:enter|esc)\b.* to\b/i;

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

/** A form's row of tabs above the question, up to where the dialog starts,
 *  with the rows it wrapped onto joined back. */
function tabsRow(lines: string[], first: number): string | undefined {
  for (let i = first - 1; i >= 0; i--) {
    if (SOLID_RULE.test(lines[i]) || TRANSCRIPT_LINE.test(lines[i])) return undefined;
    if (FORM_TABS.test(lines[i])) return lines.slice(i, i + 1 + wrappedTabs(lines, i)).join("   ");
  }
  return undefined;
}

/** Whether the numbered rows are a list typed in the agent's own message box,
 *  which marks its first row as a dialog does its highlighted option: Claude's
 *  sits right under the box's rule, where a dialog says something first, and
 *  Codex's has none of a panel's keys under it. */
function typedInBox(lines: string[], first: number, last: number): boolean {
  if (!PROMPT_ROW.test(lines[first])) return false;
  if (lines[first].startsWith("›")) return !lines.slice(last + 1).some((line) => PANEL_KEYS.test(line));
  const above = lines[first - 1] ?? "";
  return SOLID_RULE.test(above) || NAMED_RULE.test(above);
}

function readDialog(lines: string[], cols: number, { folded, unlisted }: Lacks, ink?: Ink): AgentDialog | null {
  const last = lastOptionRow(lines);
  if (last < 0) return null;
  const first = firstOptionRow(lines, last, unlisted);
  if (first < 0 || typedInBox(lines, first, last)) return null;
  const row = tabsRow(lines, first);
  const opening = OPTION.exec(lines[first])!;
  const boxed = CHECKBOX.test(opening[4]);
  const ask = row === undefined ? folded > 0 && asksUnderHint(lines, boxed) : ASK_TABS.test(row);
  const tabs = row === undefined ? undefined : readTabs(row);
  // Of a form's questions, only one already answered has its answer ticked.
  const answered = !ask || !tabs || tabs.slice(0, -1).some((tab) => tab.done);
  // The review ends at Cancel; a question whose first answer reads the same ends
  // at the box for one's own.
  const submits = ask && SUBMIT_ANSWERS.test(opening[4]) && CANCEL.test(OPTION.exec(lines[last])?.[4] ?? "");
  const goesOn = unlisted >= Number(opening[3]);
  const { options: read, submit } = readOptions(lines, first, last, cols, ask && !submits, answered, goesOn, ink);
  const options = read.filter((option) => option.key.length === 1);
  if (options.length + unlisted < 2 || !(options.some((option) => option.selected) || submit?.selected)) return null;
  const body = readBody(lines, first, folded > 0);
  const review = submits ? readAskReview(body) : tabs && readReview(body);
  const place = ask ? undefined : placeInLine(body);
  const remarks = ask || (tabs && tabs.length > 1) ? [] : readRemarks(lines, first, cols);
  return {
    ...(review || (ask ? splitAsked(body, cols) : splitBody(body, cols))),
    ...(remarks.length > 0 && { remarks }),
    ...(place && { place }),
    options,
    ...(submit && { submit }),
    ...(tabs && tabs.length > 1 && { tabs: review ? tabs.map((t, i) => ({ ...t, current: i === tabs.length - 1 })) : tabs }),
  };
}

/** The dialog at the bottom of `lines` (the screen's rows, top first), or null
 *  when the screen ends in anything else. `cols` is the screen's width; `wrong`
 *  says whether a row is drawn red, and `ink` what its characters are drawn in. */
export function parseAgentDialog(
  drawn: string[],
  cols: number,
  wrong?: (line: string) => boolean,
  ink?: Ink,
): AgentDialog | null {
  const lines = askedOverDraft(drawn) ?? drawn;
  const last = lines.findLastIndex((line) => !isBlank(line));
  const { rows, folded, unlisted } = cutFold(last >= 0 && NAMED_RULE.test(lines[last]) ? lines.slice(0, last) : lines);
  const mcpForm = readMcpForm(rows, wrong, cols, ink, lines !== drawn);
  if (mcpForm) return { question: mcpForm.message, details: [], options: [], mcpForm, ...(folded > 0 && { folded }) };
  const list = cutUnlisted(rows);
  const lacks = { folded, unlisted: unlisted + list.unlisted };
  const dialog = parseRows(list.rows, cols, lacks, ink);
  return dialog && { ...dialog, ...(folded > 0 && { folded }), ...(lacks.unlisted > 0 && { unlisted: lacks.unlisted }) };
}

function parseRows(lines: string[], cols: number, lacks: Lacks, ink?: Ink): AgentDialog | null {
  const chat = cutChatRow(lines);
  const ruled = chat && readNumbered(chat.rows, cols, lacks, ink);
  if (ruled) return withChatRow(ruled, chat.selected);
  return readNumbered(lines, cols, lacks, ink) ?? readUnnumbered(lines, cols);
}

function readNumbered(lines: string[], cols: number, lacks: Lacks, ink?: Ink): AgentDialog | null {
  const cut = withoutPreview(lines);
  const dialog = cut && readDialog(cut.rows, cols, lacks, ink);
  if (dialog) return { ...dialog, previews: true, preview: cut.preview, ...(cut.note !== undefined && { note: cut.note }) };
  return readDialog(lines, cols, lacks, ink);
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
  if (option.press) return option.press;
  if (dialog.unnumbered) return unnumberedKeys(dialog, option);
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
