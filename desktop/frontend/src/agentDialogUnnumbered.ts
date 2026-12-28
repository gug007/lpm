// Claude Code's dialogs drawn without numbers. Most mark the answer Enter picks
// and move the marker with the arrow keys: computer use, trusting a folder, or
// an approval auto mode couldn't check ("Do you want to proceed?" over No and
// Yes). One ticks boxes with Space over a row that goes on with them, the new
// MCP servers of a project, and one is a notice whose hint names a key for each
// answer. The twin of agent_dialog_unnumbered.rs.

import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import {
  ANY_RULE,
  CANCEL_HINT,
  GUTTER,
  isBlank,
  KEY_HINT,
  PANEL_EDGE,
  readBody,
  readRemarks,
  SOLID_RULE,
  splitBody,
  splitTitled,
  TYPED,
} from "./agentDialogBody";
import { DOWN, ESC, UP } from "./agentDialogForm";
import { AMEND_HINT, AMENDED, arrowsTo, SHIFT_TAB, SUBMIT_KEY, withInputs } from "./agentDialogInput";
import { inColumns } from "./agentDialogLabel";
import { carriesOn, joinWrapped } from "./agentDialogWrap";
import { capitalized } from "./speech";

// The highlighted row.
const MARKED = /^(\s*[❯›▶]\s+)\S/;
const CONFIRM_HINT = /\benter to (?:confirm|select)\b/i;
// A list to look through, such as the plugins: Esc closes it, as nothing waits on it.
const CLOSE_HINT = /\besc to close\b/i;
// What it says once words and Enter went to it: Enter is ignored until an arrow key.
const STALLED = /^\s*Not answered yet · ↑\/↓ to choose\s*$/i;
const STALLED_HINT = /^\s*To .+, press [↑↓] to .+, then Enter\b/i;
// A second row of the hint: "ctrl+g to edit script in $EDITOR".
const MORE_HINT = /^\s*ctrl\+\S+ to \S/i;
// How much of a dialog taller than the screen is above it, between its options
// and its hint.
const CUT_ROW = /^\s*↑ \d+ more lines?\s*$/;
const TICK_HINT = /^\s*space to select\b/i;
const BOX = /^\s*([❯›▶]\s+)?\[(.)\]\s+(\S.*?)\s*$/;
const GO_ROW = /^\s*([❯›▶]\s+)?(\S.*?)\s*$/;
const KEY_ACTION = /^(enter|shift\+tab|esc) to (\S.*)$/i;
const PRESSES: Record<string, string> = { enter: "\r", "shift+tab": SHIFT_TAB, esc: ESC };
const MAX_HINT_LINES = 3;

/** A dialog without numbers at the end of `lines`, or null. */
export function readUnnumbered(lines: string[], cols: number): AgentDialog | null {
  const hint = lines.findLastIndex((line) => !isBlank(line));
  if (hint < 0) return null;
  return readTicks(lines, hint, cols) ?? readNotice(lines, hint, cols) ?? readMarked(lines, hint, cols);
}

/** The options over the hint: the block of rows above it, one of them marked,
 *  each option's label starting in the column the marked row's does, where a
 *  label the CLI wrapped also carries on. Rows indented further describe the
 *  option above. The question may sit right on the options, further out than
 *  them, and has to over a hint that only Esc cancels, unless Tab amends the
 *  answer or a key edits what's asked about: a workflow asks at the top, over
 *  what it will do or its script. Right under a rule it may have a blank row
 *  under it too, as over a helper's plan. */
function readMarked(lines: string[], last: number, cols: number): AgentDialog | null {
  const wraps = !STALLED_HINT.test(lines[last]) && last > 0 && STALLED_HINT.test(`${lines[last - 1].trimEnd()} ${lines[last].trim()}`);
  const hint = wraps || (last > 0 && MORE_HINT.test(lines[last])) ? last - 1 : last;
  const end = lines.findLastIndex((line, i) => i < hint && !isBlank(line) && !CUT_ROW.test(line) && !STALLED.test(line));
  if (end < 0) return null;
  const stalled = wraps || STALLED_HINT.test(lines[hint]) || lines.slice(end + 1, hint).some((line) => STALLED.test(line));
  const confirms = stalled || CONFIRM_HINT.test(lines[hint]);
  if (CLOSE_HINT.test(lines[hint]) || (!confirms && !CANCEL_HINT.test(lines[hint]))) return null;
  let start = end;
  while (start > 0 && !isBlank(lines[start - 1])) start--;
  const marked = lines.slice(start, end + 1).filter((line) => MARKED.test(line));
  if (marked.length !== 1) return null;
  const column = MARKED.exec(marked[0])![1].length;
  // Claude's own prompt is marked in the first column.
  if (!confirms && !/^\s/.test(marked[0])) return null;
  const top = start;
  while (start < end && !MARKED.test(lines[start]) && lines[start].search(/\S/) < column) start++;
  const rule = start > top ? -1 : ruleOverQuestion(lines, start);
  const asked = rule >= 0 || (start > top && lines[start - 1].trimEnd().endsWith("?"));
  if (start > top && !asked) return null;
  const body = [...(rule < 0 ? [] : panelOver(lines, rule)), ...readBody(lines, start)];
  const amends = AMEND_HINT.test(lines[hint]) || AMENDED.test(marked[0].slice(column).trim());
  const askedAbove = !confirms && !asked;
  if (askedAbove && !((amends || hint < last) && body.some((row) => row.endsWith("?")))) return null;
  const options: AgentDialogOption[] = [];
  let above = "";
  for (const line of lines.slice(start, end + 1)) {
    const mark = MARKED.exec(line);
    const indent = line.search(/\S/);
    const text = line.trim();
    const option = options[options.length - 1];
    if (mark ? mark[1].length !== column : indent < column) return null;
    if (!mark && indent > column) {
      if (!option) return null;
      option.description = option.description ? joinWrapped(option.description, above, line, cols) : text;
    } else if (!mark && option && !option.description && carriesOn(above, line, cols)) {
      option.label = joinWrapped(option.label, above, line, cols);
    } else {
      const label = mark ? line.slice(column).trim() : text;
      options.push({ key: String(options.length + 1), label, description: "", selected: !!mark, typed: false });
    }
    above = line;
  }
  if (options.length < 2) return null;
  const read = inColumns(options).map((option) => {
    const label = option.label.replace(KEY_HINT, "");
    return { ...option, label, typed: TYPED.test(label) };
  });
  const answers = { unnumbered: true, ...(stalled && { stalled }) };
  if (confirms && !asked) return { ...splitTitled(body, cols), options: read, ...answers };
  const remarks = readRemarks(lines, start, cols);
  return {
    // There a gutter holds why it needs approval, not the question.
    ...splitBody(askedAbove ? body.map((row) => row.replace(GUTTER, "")) : body, cols),
    ...(remarks.length > 0 && { remarks }),
    options: withInputs(read, [], [lines[hint]]),
    ...answers,
  };
}

/** The rule right over a question that has a blank row between it and the options at
 *  `start`, or -1. */
function ruleOverQuestion(lines: string[], start: number): number {
  const end = start - 2;
  if (end < 0 || !lines[end].trimEnd().endsWith("?")) return -1;
  const over = lines.findLastIndex((line, i) => i < end && (isBlank(line) || SOLID_RULE.test(line)));
  return over >= 0 && SOLID_RULE.test(lines[over]) ? over : -1;
}

/** What the panel that asks under `rule` says over it, from its top edge: whose plan it
 *  is, and the plan. */
function panelOver(lines: string[], rule: number): string[] {
  const edge = lines.findLastIndex((line, i) => i < rule && PANEL_EDGE.test(line));
  return edge < 0 ? [] : lines.slice(edge + 1, rule + 1).map((line) => (ANY_RULE.test(line) ? "" : line.trimEnd()));
}

/** A list of boxes over the row that goes on with the ones ticked. */
function readTicks(lines: string[], hint: number, cols: number): AgentDialog | null {
  if (!TICK_HINT.test(lines[hint])) return null;
  const end = lines.findLastIndex((line, i) => i < hint && !isBlank(line));
  const go = end > 0 && !BOX.test(lines[end]) ? GO_ROW.exec(lines[end]) : null;
  const last = lines.findLastIndex((line, i) => i < end && !isBlank(line));
  if (!go || last < 0) return null;
  let first = last + 1;
  while (first > 0 && BOX.test(lines[first - 1])) first--;
  const options = lines.slice(first, last + 1).map((line, i): AgentDialogOption => {
    const [, mark, box, label] = BOX.exec(line)!;
    return { key: String(i + 1), label, description: "", selected: !!mark, typed: false, checked: box !== " " };
  });
  const submit = { key: SUBMIT_KEY, label: go[2], description: "", selected: !!go[1], typed: false };
  if (!options.length || [...options, submit].filter((option) => option.selected).length !== 1) return null;
  return { ...splitTitled(readBody(lines, first), cols), options, submit, unnumbered: true };
}

/** A notice right under its rule, answered with the keys its hint names: "enter
 *  to stay in auto mode · shift+tab to leave for accept edits mode". */
function readNotice(lines: string[], hint: number, cols: number): AgentDialog | null {
  let start = hint;
  while (start > 0 && hint - start < MAX_HINT_LINES && !isBlank(lines[start - 1])) start--;
  const says = lines.slice(start, hint + 1).map((line) => line.trim()).join(" ");
  const keys = says.split(" · ").map((part) => KEY_ACTION.exec(part));
  if (!keys.some((key) => key?.[1].toLowerCase() === "shift+tab")) return null;
  const options: AgentDialogOption[] = [];
  for (const key of keys) {
    if (!key) return null;
    const press = PRESSES[key[1].toLowerCase()];
    const label = capitalized(key[2]);
    options.push({ key: String(options.length + 1), label, description: "", selected: press === "\r", typed: false, press });
  }
  const rule = lines.findLastIndex((line, i) => i < start && SOLID_RULE.test(line));
  const body = readBody(lines, start);
  if (rule < 0 || isBlank(lines[rule + 1]) || lines[rule + 1].trimEnd() !== body.find(Boolean)) return null;
  return { ...splitTitled(body, cols), options, notice: true };
}

/** What picks `option`: the arrow keys from the highlighted one, then Space to
 *  tick a box, nothing more for a text box, or Enter. */
export function unnumberedKeys(dialog: AgentDialog, option: AgentDialogOption): string {
  const there = arrowsTo(dialog, option) ?? "";
  const arrows = there || !dialog.stalled ? there : option.key === dialog.options[0].key ? DOWN + UP : UP + DOWN;
  if (option.input) return arrows;
  return arrows + (option.checked !== undefined ? " " : "\r");
}
