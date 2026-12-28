// The answers of a dialog read off its rows (agentDialog.ts): where the numbered list
// starts and ends, each answer's label, description and tick, and the row that submits
// a pick-many question. The twin of src-tauri/src/agent_dialog_options.rs.

import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { ANY_RULE, isBlank, KEY_HINT } from "./agentDialogBody";
import { chosenLabel } from "./agentDialogForm";
import { SUBMIT_KEY, withInputs } from "./agentDialogInput";
import { asWritten, inColumns } from "./agentDialogLabel";
import { carriesOn, describingInk, drawnOn, joinWrapped, type Ink } from "./agentDialogWrap";

export const OPTION = /^(\s*)([❯›>▶]\s*)?(\d{1,2})\.\s+(\S.*?)\s*$/;
// A pick-many question's box before each label: "[ ] Red", "[✔] Green".
export const CHECKBOX = /^\[(.)\]\s+/;
const SUBMIT_ROW = /^\s*([❯›>▶]\s*)?(Submit|Next)\s*$/;
// The row an agent takes messages on, in the first column: the text box of a
// dialog (Codex's notes) has the marker too, indented like the options.
export const PROMPT_ROW = /^[❯›](?:\s|$)/;
const INDENTED = /^\s{2,}\S/;
const TICK_COLS = 2;
const MAX_FOOTER_LINES = 3;

// The column an option's number starts in, past its indent and the highlight.
const numberColumn = (m: RegExpExecArray) => m[1].length + (m[2]?.length ?? 0);
const labelColumn = (m: RegExpExecArray) => m[0].indexOf(m[4], numberColumn(m) + m[3].length + 1);

/** `line` as an option row whose number sits in `column`, the options' own: a
 *  description that starts "2. " is indented past the number of the option it
 *  describes. A number a digit wider may sit a column to the left. */
function optionAt(line: string, column: number): RegExpExecArray | null {
  const m = OPTION.exec(line);
  return m && numberColumn(m) <= column + 1 ? m : null;
}

/** Whether the numbered row `i` is in the description of an option above it, or in
 *  the answer written in its box, over the rows its label and description take: a
 *  list there starts in the label's column or further in. */
function describes(lines: string[], i: number): boolean {
  const column = numberColumn(OPTION.exec(lines[i])!);
  let nearest = true;
  for (let j = i - 1; j >= 0 && !isBlank(lines[j]); j--) {
    const m = OPTION.exec(lines[j]);
    if (!m && !INDENTED.test(lines[j])) return false;
    if (m && (nearest ? !optionAt(lines[i], numberColumn(m)) : column >= labelColumn(m))) return true;
    if (m) nearest = false;
  }
  return false;
}

/** The last option's row. Few rows come under it as far out as its number, however
 *  many its description or the text in its box takes. */
export function lastOptionRow(lines: string[]): number {
  const under: number[] = [];
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = OPTION.exec(lines[i]);
    if (m && !describes(lines, i)) {
      return under.filter((indent) => indent <= numberColumn(m)).length > MAX_FOOTER_LINES ? -1 : i;
    }
    // A numbered message the user just sent reads like options, but has the
    // prompt below it.
    if (PROMPT_ROW.test(lines[i])) return -1;
    if (!isBlank(lines[i]) && !ANY_RULE.test(lines[i])) under.push(lines[i].search(/\S/));
  }
  return -1;
}

/** The row of option 1, walking up from the last option through the rows
 *  between them: descriptions, wrapped labels, rules and blank lines. With
 *  answers `unlisted`, the first one shown, whose number says how many of those
 *  come before it. */
export function firstOptionRow(lines: string[], last: number, unlisted: number): number {
  const at = OPTION.exec(lines[last])!;
  const column = numberColumn(at);
  let expected = Number(at[3]);
  let top = -1;
  const shown = () => (expected <= unlisted ? top : -1);
  for (let i = last; i >= 0; i--) {
    const m = optionAt(lines[i], column);
    if (m) {
      if (Number(m[3]) !== expected) return shown();
      if (expected === 1) return i;
      expected--;
      top = i;
    } else if (isBlank(lines[i]) && shown() >= 0) {
      return top;
    } else if (
      !isBlank(lines[i]) &&
      !ANY_RULE.test(lines[i]) &&
      !INDENTED.test(lines[i]) &&
      !SUBMIT_ROW.test(lines[i])
    ) {
      return shown();
    }
  }
  return shown();
}

export function readOptions(
  lines: string[],
  first: number,
  last: number,
  cols: number,
  ask: boolean,
  answered: boolean,
  goesOn: boolean,
  ink?: Ink,
): Pick<AgentDialog, "options" | "submit"> {
  const options: AgentDialogOption[] = [];
  const ruled: boolean[] = [];
  let rule = false;
  let submit: AgentDialogOption | undefined;
  let above = "";
  let edge = cols;
  let describing: string | undefined;
  let labelled = 0;
  let end = last;
  while (ask && end + 1 < lines.length && !isBlank(lines[end + 1])) end++;
  const next = lines.findIndex((line, i) => i > end && !isBlank(line));
  // With answers left out, a blank row comes between them.
  if (ask && next > 0 && SUBMIT_ROW.test(lines[next])) end = next;
  const column = numberColumn(OPTION.exec(lines[first])!);
  for (let i = first; i <= end; i++) {
    const line = lines[i];
    const m = optionAt(line, column);
    if (m) {
      // The tick is at the end of its first row, in columns of its own.
      const { label, chosen } = answered ? chosenLabel(m[4]) : { label: m[4], chosen: false };
      options.push({ key: m[3], label, description: "", selected: !!m[2], typed: false, ...(chosen && { chosen }) });
      ruled.push(rule);
      rule = false;
      above = chosenLabel(line).label;
      edge = chosen ? cols - TICK_COLS : cols;
      labelled = line.trimEnd().length - m[4].length + (CHECKBOX.exec(m[4])?.[0].length ?? 0);
      describing = describingInk(line, numberColumn(m), labelled, ink);
      continue;
    }
    if (ANY_RULE.test(line)) rule = true;
    const option = options[options.length - 1];
    if (!option || isBlank(line) || ANY_RULE.test(line)) {
      above = "";
      continue;
    }
    // An answer in one's own words can have such a line too, further in.
    const row = SUBMIT_ROW.exec(line);
    if (row && CHECKBOX.test(option.label) && line.indexOf(row[2]) < labelled) {
      submit = { key: SUBMIT_KEY, label: row[2], description: "", selected: !!row[1], typed: false };
      above = "";
      continue;
    }
    if (option.description) option.description = joinWrapped(option.description, above, line, cols);
    else if (drawnOn(above, line, describing, ink) ?? carriesOn(above, line, edge, ask)) {
      option.label = joinWrapped(option.label, above, line, edge);
    } else option.description = line.trim();
    above = line;
    edge = cols;
  }
  // The agent's own words can end like a key hint or a tick, or start like a box:
  // those are Claude's only where it draws them.
  const boxes = !ask || options.every((option) => CHECKBOX.test(option.label));
  const read = (ask ? options.map(asWritten) : inColumns(options)).map((option) => {
    const hinted = ask ? option.label : option.label.replace(KEY_HINT, "");
    const { label, chosen } = answered ? chosenLabel(hinted) : { label: hinted, chosen: false };
    if (chosen) option.chosen = true;
    const box = boxes ? CHECKBOX.exec(label) : null;
    if (!box) return { ...option, label };
    return { ...option, label: label.slice(box[0].length), checked: box[1] !== " " };
  });
  return { options: withInputs(read, ruled, lines.slice(last + 1), ask, goesOn), ...(submit && { submit }) };
}
