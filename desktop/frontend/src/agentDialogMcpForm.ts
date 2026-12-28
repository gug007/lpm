// The form Claude Code draws when an MCP server asks for input (an elicitation):
// its fields, one highlighted, under the server's message and over Accept and
// Decline — or no fields, only the question, or a link the server asks to open.
// Read off the screen, and filled in with the keys the terminal takes: ↑/↓ from
// field to field, letters into a text field, → opening a list and ← closing it,
// Space picking in a list or flipping a yes/no, Backspace clearing.

import { joinWrapped, rowWidth, type Ink } from "./agentDialogWrap";
import { textWidth } from "./charWidth";

const HEADER = /^\s*MCP server [“"](.+?)[”"] (requests your input|wants to open a URL)\s*$/;
const BUTTONS = /^\s*(❯\s+)?Accept\s+(❯\s+)?Decline\s*$/;
const HINT = /^(?=.*\bEsc to cancel\b)(?=.*(↑\/↓ to navigate|←\/→ to switch))/i;
// Its value is beside it, or on a screen too narrow for that, on the row below.
const FIELD = /^(\s*)(❯\s+)?(\S.*?)(\*)?:(?:\s{2,}(\S.*?))?\s*$/;
const VALUE_INDENT = 2;
// A value the screen has no room for ends in "…" this close to its edge.
const CUT_SLACK = 8;
// While a text is written its rows end sooner, and hold only so much.
const CURSOR_COLS = 5;
const WRITING_COLS = 61;
const CHOICE = /^\s*(❯\s+)?([◯◉☐☒])\s+(.+?)\s*$/;
const MORE = /^\s*([↑↓]) (\d+) more\s*$/;
const GUTTER = /^\s*│ ?/;
const MARKED = /^\s*❯/;
const PLACEHOLDER = "Type something…";
const UNSET = "not set";
const UP = "\x1b[A";
const DOWN = "\x1b[B";
const RIGHT = "\x1b[C";
const LEFT = "\x1b[D";
const BACKSPACE = "\x7f";

export interface McpFormChoice {
  label: string;
  picked: boolean;
  current: boolean;
}

export interface McpFormField {
  label: string;
  required: boolean;
  /** What it holds, "" while it holds nothing. */
  value: string;
  /** The screen has room for the start of `value` only, and "…" after it. */
  cut?: true;
  current: boolean;
  /** How the highlighted field takes an answer; the others don't say. */
  kind?: "text" | "list" | "toggle";
  /** A list opened under it: its choices, any number of them picked when `many`. */
  choices?: McpFormChoice[];
  many?: boolean;
  /** Choices scrolled out of sight above and below the ones shown. */
  choicesAbove?: number;
  choicesBelow?: number;
  /** What the form says is wrong with it. */
  error?: string;
  /** What the server says it's for, shown under it. */
  description?: string;
}

export interface McpForm {
  server: string;
  message: string;
  fields: McpFormField[];
  /** Fields scrolled out of sight above and below the ones shown. */
  above: number;
  below: number;
  /** The button highlighted, when no field is. */
  button?: "accept" | "decline";
  /** The link the server asks to open, in place of fields. */
  url?: string[];
}

export type McpFormAction =
  | { kind: "field"; to: number }
  | { kind: "text"; text: string }
  | { kind: "open" }
  | { kind: "close" }
  | { kind: "choose"; to: number }
  | { kind: "more"; by: 1 | -1 }
  | { kind: "toggle"; to: "Yes" | "No" }
  | { kind: "unset" }
  | { kind: "accept" }
  | { kind: "decline" };

const indent = (line: string) => line.length - line.trimStart().length;

/** The MCP form on screen, or null when there is none. `wrong` says whether a
 *  row is drawn red, as what's wrong with a field is and what it's for isn't, and
 *  `ink` what its characters are drawn in: a text's rows are as its first is. A form
 *  `held` over unsent text has another hint, already cut off `lines`. */
export function readMcpForm(
  lines: string[],
  wrong: (line: string) => boolean = () => false,
  cols = 0,
  ink?: Ink,
  held = false,
): McpForm | null {
  const top = lines.findLastIndex((line) => HEADER.test(line));
  if (top < 0) return null;
  const hint = held
    ? lines.length
    : lines.findIndex((line, i) => i > top && HINT.test(`${line.trimEnd()} ${lines[i + 1]?.trim() ?? ""}`));
  const buttons = lines.findIndex((line, i) => i > top && BUTTONS.test(line));
  if (hint < 0 || buttons < 0 || buttons > hint) return null;
  const [, server, asks] = HEADER.exec(lines[top])!;
  const link = asks !== "requests your input";
  let i = top + 1;
  if (link) while (i < buttons && !lines[i].trim()) i++;
  const message: string[] = [];
  for (; i < buttons && lines[i].trim(); i++) message.push(lines[i].trim());
  // A form's message goes on at the header's column, where its fields sit further in.
  for (let at = i; !link && at < buttons; at++) {
    if (!lines[at].trim()) continue;
    if (indent(lines[at]) > indent(lines[top]) || MARKED.test(lines[at])) break;
    message.push(lines[at].trim());
    i = at + 1;
  }
  const form: McpForm = { server, message: message.join(" "), fields: [], above: 0, below: 0 };
  if (link) form.url = readLink(lines.slice(i, buttons));
  else readFields(lines.slice(i, buttons), form, wrong, cols, ink, ink?.(lines[hint] ?? ""));
  const pressed = BUTTONS.exec(lines[buttons])!;
  if (pressed[1]) form.button = "accept";
  else if (pressed[2]) form.button = "decline";
  const current = form.fields.find((field) => field.current);
  const says = `${lines[hint]?.trimEnd() ?? ""} ${lines[hint + 1]?.trim() ?? ""}`;
  const toggles = held ? /^(?:Yes|No)$/.test(current?.value ?? "") : /\bSpace to toggle\b/i.test(says);
  if (current) current.kind = current.choices || current.kind === "list" ? "list" : toggles ? "toggle" : "text";
  if (current?.choices) current.value = current.choices.filter((choice) => choice.picked).map((choice) => choice.label).join(", ");
  return form;
}

/** A link's rows as one link: it holds no spaces, so a row without any carries on
 *  the one above. */
function readLink(rows: string[]): string[] {
  const link: string[] = [];
  for (const row of rows.map((line) => line.replace(GUTTER, "").trim()).filter(Boolean)) {
    if (link.length && !/\s/.test(`${link[link.length - 1]}${row}`)) link[link.length - 1] += row;
    else link.push(row);
  }
  return link;
}

/** `grey` is what the hint is drawn in, as is what a field is for. */
function readFields(
  rows: string[],
  form: McpForm,
  wrong: (line: string) => boolean,
  cols: number,
  ink?: Ink,
  grey?: string,
) {
  let column = -1;
  let valueBelow = false;
  // The last row of the text read last, while the rows under it may carry it on.
  let text: { row: string; at: number; ink: string } | null = null;
  const textFrom = (row: string, at: number, value: string) => {
    const drawn = value ? ink?.(row, at) : undefined;
    return drawn && drawn !== grey ? { row, at: textWidth(row.slice(0, at)), ink: drawn } : null;
  };
  for (const line of rows) {
    if (!line.trim()) continue;
    const more = MORE.exec(line);
    if (more) {
      const list = form.fields[form.fields.length - 1];
      const inList = list?.current && indent(line) > column;
      const hidden = Number(more[2]);
      if (more[1] === "↑") inList ? (list.choicesAbove = hidden) : (form.above = hidden);
      else inList ? (list.choicesBelow = hidden) : (form.below = hidden);
      continue;
    }
    const field = FIELD.exec(line);
    const at = field ? field[1].length + (field[2]?.length ?? 0) : -1;
    if (field && (column < 0 || at <= column)) {
      column = at;
      const added = readField(field);
      form.fields.push(cutShort(added, line, cols));
      valueBelow = !field[5];
      text = textFrom(line, line.trimEnd().length - (field[5]?.length ?? 0), added.value);
      continue;
    }
    const last = form.fields[form.fields.length - 1];
    if (!last || indent(line) <= column) continue;
    if (valueBelow) {
      valueBelow = false;
      if (indent(line) <= column + VALUE_INDENT) {
        setValue(last, line.trim());
        cutShort(last, line, cols);
        text = textFrom(line, indent(line), last.value);
        continue;
      }
    }
    if (text && indent(line) === text.at && ink?.(line, indent(line)) === text.ink) {
      const edge = last.current ? Math.min(cols - CURSOR_COLS, text.at + WRITING_COLS) : cols;
      last.value = joinWrapped(last.value, text.row, line, edge);
      text = { ...text, row: line };
      continue;
    }
    text = null;
    // Under a field: the choices of its open list, what it's for, or what is wrong with it.
    const choice = CHOICE.exec(line);
    if (choice) {
      last.many = choice[2] === "☐" || choice[2] === "☒";
      (last.choices ??= []).push({ label: choice[3], picked: choice[2] === "◉" || choice[2] === "☒", current: !!choice[1] });
    } else {
      const note = wrong(line) ? "error" : "description";
      last[note] = last[note] ? `${last[note]} ${line.trim()}` : line.trim();
    }
  }
}

function readField(m: RegExpExecArray): McpFormField {
  const field: McpFormField = { label: m[3], required: !!m[4], value: "", current: !!m[2] };
  setValue(field, m[5] ?? "");
  return field;
}

/** `field`, marked where `row`, the last of its value, has no room for the rest. */
function cutShort(field: McpFormField, row: string, cols: number): McpFormField {
  if (!field.current && field.kind !== "list" && field.value.endsWith("…") && rowWidth(row) >= cols - CUT_SLACK) field.cut = true;
  return field;
}

function setValue(field: McpFormField, shown: string) {
  if (shown.startsWith("▸ ")) field.kind = "list";
  const value = shown.replace(/^▸ /, "");
  field.value = value === "▾" || value === UNSET || value === PLACEHOLDER ? "" : value;
}

/** Whether `a` and `b` are the same form, whatever is filled in on it now. */
export function sameMcpForm(a: McpForm | undefined, b: McpForm | undefined): boolean {
  if (!a || !b) return a === b;
  return (
    a.server === b.server &&
    a.message === b.message &&
    a.url?.join("\n") === b.url?.join("\n") &&
    a.fields.map((field) => field.label).join("\n") === b.fields.map((field) => field.label).join("\n")
  );
}

const MAX_TEXT_CHARS = 1000;

/** What may be typed into a text field, as the Mac takes it from a phone
 *  (agent_dialog_mcp.rs): one line, without control keys or spaces at its ends. */
export function plainText(text: string): string {
  return [...text.replace(/[\r\n]/g, " ")]
    .filter((c) => !/\p{Cc}/u.test(c))
    .join("")
    .trim();
}

const marked = (choices: McpFormChoice[]) => Math.max(0, choices.findIndex((choice) => choice.current));
const move = (by: number) => (by ? [(by > 0 ? DOWN : UP).repeat(Math.abs(by))] : []);

/** The writes that do `action` on `form` as it shows now, one for each kind of
 *  key, so the form draws what it did before the next. */
export function mcpFormWrites(form: McpForm, action: McpFormAction): string[] {
  const at = form.fields.findIndex((field) => field.current);
  const field = form.fields[at];
  // ↓ moves through an open list's choices, so a move first closes it.
  const closing = field?.choices ? [LEFT] : [];
  switch (action.kind) {
    case "field": {
      // A field shown, or the one just past either end the form scrolls to.
      if (!Number.isInteger(action.to) || action.to < -1 || action.to > form.fields.length) return [];
      const from = at >= 0 ? at : form.fields.length;
      const off = form.button === "decline" ? [LEFT] : [];
      const by = action.to - from;
      return [...off, ...closing, ...move(by)];
    }
    case "text": {
      if (field?.kind !== "text") return [];
      const text = plainText(action.text);
      // Words added at the end go in there, whatever the row has no room to show.
      if (field.value && !field.cut && text.startsWith(field.value)) return text === field.value ? [] : [text.slice(field.value.length)];
      return [...(field.value ? [BACKSPACE.repeat(MAX_TEXT_CHARS)] : []), ...(text ? [text] : [])];
    }
    case "open":
      return field?.kind === "list" && !field.choices ? [RIGHT] : [];
    case "close":
      return closing;
    case "choose": {
      const choices = field?.choices;
      if (!choices || !choices[action.to]) return [];
      return [...move(action.to - marked(choices)), " "];
    }
    case "more": {
      const choices = field?.choices;
      const hidden = (action.by > 0 ? field?.choicesBelow : field?.choicesAbove) ?? 0;
      if (!choices || !hidden) return [];
      // The list scrolls to keep the marker in its middle: a page further on.
      const middle = Math.floor(choices.length / 2);
      const on = marked(choices);
      if (action.by > 0) return move(Math.min(choices.length + middle - on, choices.length - 1 - on + hidden));
      return move(-Math.min(choices.length - middle + on, on + hidden));
    }
    case "toggle":
      if (field?.kind !== "toggle" || field.value === action.to) return [];
      return field.value || action.to === "Yes" ? [" "] : [" ", " "];
    case "unset":
      return field && field.kind !== "text" ? [BACKSPACE] : [];
    case "accept":
    case "decline": {
      const across = action.kind === "decline" ? [RIGHT] : [];
      if (form.button === action.kind) return ["\r"];
      if (form.button) return [action.kind === "accept" ? LEFT : RIGHT, "\r"];
      const down = form.fields.length - at + form.below;
      return [...closing, ...move(down), ...across, "\r"];
    }
  }
}
