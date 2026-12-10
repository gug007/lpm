// The form Claude Code draws when an MCP server asks for input (an elicitation):
// its fields, one highlighted, under the server's message and over Accept and
// Decline — or no fields, only the question, or a link the server asks to open.
// Read off the screen, and filled in with the keys the terminal takes: ↑/↓ from
// field to field, letters into a text field, → opening a list and ← closing it,
// Space picking in a list or flipping a yes/no, Backspace clearing.

const HEADER = /^\s*MCP server [“"](.+?)[”"] (requests your input|wants to open a URL)\s*$/;
const BUTTONS = /^\s*(❯\s+)?Accept\s+(❯\s+)?Decline\s*$/;
const HINT = /^(?=.*\bEsc to cancel\b)(?=.*(↑\/↓ to navigate|←\/→ to switch))/i;
const FIELD = /^(\s*)(❯\s+)?(\S.*?)(\*)?:\s{2,}(\S.*?)\s*$/;
const CHOICE = /^\s*(❯\s+)?([◯◉☐☒])\s+(.+?)\s*$/;
const MORE = /^\s*([↑↓]) (\d+) more\s*$/;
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
  current: boolean;
  /** How the highlighted field takes an answer; the others don't say. */
  kind?: "text" | "list" | "toggle";
  /** A list opened under it: its choices, any number of them picked when `many`. */
  choices?: McpFormChoice[];
  many?: boolean;
  /** What the form says is wrong with it. */
  error?: string;
  /** What the server says it's for, shown faint under it. */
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
  /** The link the server asks to open, as its rows show it, in place of fields. */
  url?: string[];
}

export type McpFormAction =
  | { kind: "field"; to: number }
  | { kind: "text"; text: string }
  | { kind: "open" }
  | { kind: "close" }
  | { kind: "choose"; to: number }
  | { kind: "toggle"; to: "Yes" | "No" }
  | { kind: "unset" }
  | { kind: "accept" }
  | { kind: "decline" };

const indent = (line: string) => line.length - line.trimStart().length;

/** The MCP form on screen, or null when there is none. `faint` says whether a
 *  row is drawn faint, as a field's description is and what's wrong with it isn't. */
export function readMcpForm(lines: string[], faint: (line: string) => boolean = () => false): McpForm | null {
  const top = lines.findLastIndex((line) => HEADER.test(line));
  if (top < 0) return null;
  const hint = lines.findIndex((line, i) => i > top && HINT.test(line));
  const buttons = lines.findIndex((line, i) => i > top && BUTTONS.test(line));
  if (hint < 0 || buttons < 0 || buttons > hint) return null;
  const [, server, asks] = HEADER.exec(lines[top])!;
  const link = asks !== "requests your input";
  let i = top + 1;
  if (link) while (i < buttons && !lines[i].trim()) i++;
  const message: string[] = [];
  for (; i < buttons && lines[i].trim(); i++) message.push(lines[i].trim());
  const form: McpForm = { server, message: message.join(" "), fields: [], above: 0, below: 0 };
  if (link) form.url = lines.slice(i, buttons).map((line) => line.trim()).filter(Boolean);
  else readFields(lines.slice(i, buttons), form, faint);
  const pressed = BUTTONS.exec(lines[buttons])!;
  if (pressed[1]) form.button = "accept";
  else if (pressed[2]) form.button = "decline";
  const current = form.fields.find((field) => field.current);
  if (current) current.kind = current.choices || current.kind === "list" ? "list" : / Space to toggle\b/i.test(lines[hint]) ? "toggle" : "text";
  if (current?.choices) current.value = current.choices.filter((choice) => choice.picked).map((choice) => choice.label).join(", ");
  return form;
}

function readFields(rows: string[], form: McpForm, faint: (line: string) => boolean) {
  let column = -1;
  for (const line of rows) {
    if (!line.trim()) continue;
    const more = MORE.exec(line);
    if (more) {
      if (more[1] === "↑") form.above = Number(more[2]);
      else form.below = Number(more[2]);
      continue;
    }
    const field = FIELD.exec(line);
    const at = field ? field[1].length + (field[2]?.length ?? 0) : -1;
    if (field && (column < 0 || at <= column)) {
      column = at;
      form.fields.push(readField(field));
      continue;
    }
    const last = form.fields[form.fields.length - 1];
    if (!last || indent(line) <= column) continue;
    // Under a field: the choices of its open list, what it's for, or what is wrong with it.
    const choice = CHOICE.exec(line);
    if (choice) {
      last.many = choice[2] === "☐" || choice[2] === "☒";
      (last.choices ??= []).push({ label: choice[3], picked: choice[2] === "◉" || choice[2] === "☒", current: !!choice[1] });
    } else {
      const note = faint(line) ? "description" : "error";
      last[note] = last[note] ? `${last[note]} ${line.trim()}` : line.trim();
    }
  }
}

function readField(m: RegExpExecArray): McpFormField {
  const field: McpFormField = { label: m[3], required: !!m[4], value: m[5], current: !!m[2] };
  if (field.value === "▾") field.value = "";
  else if (field.value.startsWith("▸ ")) {
    field.kind = "list";
    field.value = field.value.slice(2);
  }
  if (field.value === UNSET || field.value === PLACEHOLDER) field.value = "";
  return field;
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
 *  (agent_dialog_mcp.rs): one line, without control keys, and without spaces at
 *  its ends, which the field's row doesn't show, so the next change would clear
 *  too few. */
function plainText(text: string): string {
  return [...text.replace(/[\r\n]/g, " ")]
    .filter((c) => !/\p{Cc}/u.test(c))
    .slice(0, MAX_TEXT_CHARS)
    .join("")
    .trim();
}

/** The writes that do `action` on `form` as it shows now, one key each, so the
 *  form draws each before the next. */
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
      return [...off, ...closing, ...Array(Math.abs(by)).fill(by > 0 ? DOWN : UP)];
    }
    case "text": {
      if (field?.kind !== "text") return [];
      const text = plainText(action.text);
      return [...Array([...field.value].length).fill(BACKSPACE), ...(text ? [text] : [])];
    }
    case "open":
      return field?.kind === "list" && !field.choices ? [RIGHT] : [];
    case "close":
      return closing;
    case "choose": {
      const choices = field?.choices;
      if (!choices || !choices[action.to]) return [];
      const by = action.to - Math.max(0, choices.findIndex((choice) => choice.current));
      return [...Array(Math.abs(by)).fill(by > 0 ? DOWN : UP), " "];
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
      return [...closing, ...Array(down).fill(DOWN), ...across, "\r"];
    }
  }
}
