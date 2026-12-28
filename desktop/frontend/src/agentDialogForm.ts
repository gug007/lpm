// Claude Code's question form, when it asks several questions at once: a row of
// tabs over the question (one per question, then Submit), a preview beside the
// options when they have one, and a note to go with the answer. Read off the
// screen beside the dialog itself (agentDialog.ts), and moved through with the
// keys the terminal takes: Tab or → to the next question, ← back, n for a note,
// Esc to cancel.

export interface AgentDialogTab {
  label: string;
  /** A question answered (☒), or the form's last tab, Submit (✔). */
  done: boolean;
  /** The question on screen now, drawn highlighted. */
  current: boolean;
}

// "☐ Color", or "←  ☐ Color  ☒ Size  ✔ Submit  →". From Claude Code 2.1.339,
// "Ask · Color", or "Ask  Color   Size ✔   Submit".
export const FORM_TABS = /^\s*(?:(?:←\s*)?[☐☒✔]\s|Ask(?: · | {2,})\S)/;
export const ASK_TABS = /^\s*Ask(?: · | {2,})(?=\S)/;
// Two spaces can stand in a label: Claude leaves two columns to an emoji newer than
// the terminal's widths, which draws it over one.
const ASK_GAP = /\s{3,}/;
const TAB_SPLIT = /\s{2,}(?=[☐☒✔]\s)/;
const NOTE = /^\s*Notes:\s?(.*?)\s*$/;
// What the notes row says while it holds nothing: before n, and once open.
const NO_NOTE = /^(?:press n to add notes|add notes on this design…?)$/i;
// An answer already given, ticked after its label.
const CHOSEN = /\s+✔$/;
const REVIEW_QUESTION = /^\s*●\s+(.*)$/;
const REVIEW_ANSWER = /^\s*→\s+(.*)$/;
// "Color:  Red", under the "Ask" tabs.
const ASK_REVIEW = /^\s*(\S.*?):\s{2,}(\S.*)$/;
const REVIEW_TITLE = "Review your answers";
const CANCEL = /^cancel$/i;
const PREVIEW_ROW = /\s│(.*)│\s*$/;

const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
export const UP = "\x1b[A";
export const DOWN = "\x1b[B";
export const ESC = "\x1b";
const CLEAR_LINE = "\x15";

/** Whether `row` is one a form's tabs row wrapped onto, when its tabs didn't
 *  fit: right under it, indented past it. A blank row parts the tabs from the
 *  question. */
const wrapsTabs = (row: string, tabs: string) => row.search(/\S/) > tabs.search(/\S/) && !FORM_TABS.test(row);

/** How many rows under the tabs row `lines[row]` its tabs wrapped onto. */
export function wrappedTabs(lines: string[], row: number): number {
  let n = 0;
  while (row + n + 1 < lines.length && wrapsTabs(lines[row + n + 1], lines[row])) n++;
  return n;
}

/** The tabs a form's tabs row names, none of them current: the screen's text
 *  can't tell which is (see withCurrentTab). */
export function readTabs(row: string): AgentDialogTab[] {
  if (ASK_TABS.test(row)) {
    const labels = row.replace(ASK_TABS, "").trim().split(ASK_GAP);
    return labels.map((tab, i) => {
      const { label, chosen } = chosenLabel(tab);
      return { label, done: chosen || i === labels.length - 1, current: false };
    });
  }
  return row
    .trim()
    .replace(/^←\s*/, "")
    .replace(/\s*→$/, "")
    .split(TAB_SPLIT)
    .map((tab) => ({ label: tab.slice(1).trim(), done: tab[0] !== "☐", current: false }));
}

/** `tabs` with the one drawn highlighted marked current: `lit` is the text of
 *  the tabs row's highlighted cells, its box and label, and `before` the row's
 *  text left of them, which tells apart tabs that share a label. */
export function withCurrentTab(tabs: AgentDialogTab[], lit: string, before = ""): AgentDialogTab[] {
  const { label } = chosenLabel(lit.trim().replace(/^[☐☒✔]\s*/, ""));
  if (!label) return tabs;
  const same = tabs.flatMap((tab, i) => (tab.label === label ? [i] : []));
  if (!same.length) return tabs;
  const at = same[Math.min(before.split(label).length - 1, same.length - 1)];
  return tabs.map((tab, i) => ({ ...tab, current: i === at }));
}

/** Whether picking `option` on a form's last step drops its answers instead of
 *  sending them. */
export function cancelsForm(tabs: AgentDialogTab[] | undefined, option: { label: string }): boolean {
  return !!tabs?.[tabs.length - 1]?.current && CANCEL.test(option.label);
}

/** The question on screen's tab, or -1 when the form shows none current. */
export function currentTab(tabs: AgentDialogTab[] | undefined): number {
  return tabs?.findIndex((tab) => tab.current) ?? -1;
}

/** Which of a form's questions is on screen. Null for a question of its own, on
 *  the last step, whose title says what it is, and where none shows as current. */
export function questionStep(
  tabs: AgentDialogTab[] | undefined,
): { number: number; total: number; name: string } | null {
  const total = (tabs?.length ?? 0) - 1;
  const at = currentTab(tabs);
  if (!tabs || total < 2 || at < 0 || at === total) return null;
  return { number: at + 1, total, name: tabs[at].label };
}

/** A label without the tick that says it was the answer given, and whether it had one. */
export function chosenLabel(label: string): { label: string; chosen: boolean } {
  return CHOSEN.test(label) ? { label: label.replace(CHOSEN, ""), chosen: true } : { label, chosen: false };
}

/** The form's last step, its answers to review before Submit: the title over
 *  them, and each question with its answer. Null when `body` lists none. */
export function readReview(body: string[]): { question: string; details: string[] } | null {
  const rows = body.filter(Boolean);
  const first = rows.findIndex((row) => REVIEW_QUESTION.test(row));
  if (first < 0 || !rows.slice(first).some((row) => REVIEW_ANSWER.test(row))) return null;
  const pairs: [string, string][] = [];
  for (const row of rows.slice(first)) {
    const asked = REVIEW_QUESTION.exec(row);
    const answer = REVIEW_ANSWER.exec(row);
    const pair = pairs[pairs.length - 1];
    if (asked) pairs.push([asked[1].trim(), ""]);
    else if (answer && pair) pair[1] = answer[1].trim();
    else if (pair) pair[pair[1] ? 1 : 0] += ` ${row.trim()}`;
  }
  return {
    question: rows.slice(0, first).map((row) => row.trim()).join(" "),
    details: pairs.map(([asked, answer]) => `${asked} → ${answer}`),
  };
}

/** The same, under the "Ask" tabs: each question's tab and its answer. */
export function readAskReview(body: string[]): { question: string; details: string[] } {
  const details: string[] = [];
  for (const row of body.filter(Boolean)) {
    const pair = ASK_REVIEW.exec(row);
    if (pair) details.push(`${pair[1]} → ${pair[2].trim()}`);
    else if (details.length) details[details.length - 1] += ` ${row.trim()}`;
  }
  return { question: REVIEW_TITLE, details };
}

/** The preview box's rows, between its top (`top`) and bottom (`bottom`)
 *  borders, without the borders and the space inside them. */
export function readPreview(lines: string[], top: number, bottom: number): string[] {
  const rows = lines.slice(top + 1, bottom).map((line) => PREVIEW_ROW.exec(line)?.[1] ?? "");
  const padded = rows.every((row) => !row || row.startsWith(" "));
  const inner = rows.map((row) => (padded ? row.slice(1) : row).trimEnd());
  while (inner.length && !inner[inner.length - 1]) inner.pop();
  while (inner.length && !inner[0]) inner.shift();
  return inner;
}

/** The note under a preview, "" while there is none, from the rows under the
 *  box in its column; undefined when the form takes no note there. */
export function readNote(lines: string[], from: number, edge: number): string | undefined {
  for (let i = from; i < lines.length; i++) {
    if (lines[i].search(/\S/) < edge) continue;
    const note = NOTE.exec(lines[i]);
    if (note) return NO_NOTE.test(note[1]) ? "" : note[1];
  }
  return undefined;
}

/** The keys that move the form from the question on screen to tab `to`, or ""
 *  when it shows none current. */
export function tabKeys(tabs: AgentDialogTab[] | undefined, to: number): string {
  const at = currentTab(tabs);
  if (at < 0 || !tabs || to < 0 || to >= tabs.length) return "";
  return (to > at ? RIGHT : LEFT).repeat(Math.abs(to - at));
}

/** The writes that leave `text` as the question's note: open it, clear what
 *  it held, type, and close it, keeping it. n is its own write, so the terminal
 *  reads it as the key that opens the note; Esc goes with what comes before it,
 *  as an Esc written alone is the one that stops the agent (agentturn.rs). */
export function noteWrites(text: string): string[] {
  const line = text.replace(/\s+/g, " ").trim();
  return line ? ["n", CLEAR_LINE, line + ESC] : ["n", CLEAR_LINE + ESC];
}

/** What the form's keys do: move to a tab, to the next or previous question,
 *  move the highlight (and with it the preview), write the note, or cancel. */
export type FormAction =
  | { kind: "tab"; to: number }
  | { kind: "step"; by: 1 | -1 }
  | { kind: "move"; by: 1 | -1 }
  | { kind: "note"; text: string }
  | { kind: "cancel" };

interface Highlighted {
  options?: { selected: boolean; unnumbered?: boolean; input?: boolean; checked?: boolean }[];
  submit?: { selected: boolean };
}

/** How many rows up from the box highlighted, or from Submit, the nearest listed answer is. */
function rowsToChoice({ options = [], submit }: Highlighted): number {
  if (options.some((option) => option.selected && option.input)) return 1;
  if (!submit?.selected) return 0;
  const last = options.findLast((option) => option.checked !== undefined);
  return last?.input ? 2 : 1;
}

/** The writes that do `action` on `dialog` as it shows now. A note can't be
 *  opened from a preview's "Chat about this", so the highlight leaves it first;
 *  nor can another question be gone to from the box of an answer in your own
 *  words, which takes the arrows and Tab as its own, or from Submit under it. */
export function formWrites(dialog: Highlighted & { tabs?: AgentDialogTab[] }, action: FormAction): string[] {
  const off = UP.repeat(rowsToChoice(dialog));
  switch (action.kind) {
    case "tab": {
      const keys = tabKeys(dialog.tabs, action.to);
      return keys ? [off, keys].filter(Boolean) : [];
    }
    case "step":
      return [off, action.by > 0 ? "\t" : LEFT].filter(Boolean);
    case "move":
      return [action.by > 0 ? DOWN : UP];
    case "note":
      return dialog.options?.some((option) => option.selected && option.unnumbered)
        ? [UP, ...noteWrites(action.text)]
        : noteWrites(action.text);
    case "cancel":
      return [ESC];
  }
}
