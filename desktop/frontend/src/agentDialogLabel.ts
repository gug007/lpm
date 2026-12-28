// What an answer's rows say, put as it was written: Claude draws a line break in its
// own answers as "�", and an invisible character by its code. A few of its own
// dialogs draw what each answer does in a column beside it. The twin of
// agent_dialog_label.rs.

import type { AgentDialogOption } from "./agentDialog";

const COLOR_CODE = /�\[[\d;]*m/g;
const UNSEEN = /<U\+[0-9A-F]{4,6}>/g;
const LINE_BREAK = /\s*�[\s�]*/g;
const COLUMNS = /^(\S.*?)\s{2,}(\S.*)$/;

const written = (text: string, lineBreak: string) =>
  text.replace(COLOR_CODE, "").replace(UNSEEN, "").replace(LINE_BREAK, lineBreak).trim();

/** An answer of the agent's own as it wrote it. */
export function asWritten(option: AgentDialogOption): AgentDialogOption {
  return { ...option, label: written(option.label, " "), description: written(option.description, "\n") };
}

/** `options` with what's in a column beside each label as its description, where
 *  every one has it there. */
export function inColumns(options: AgentDialogOption[]): AgentDialogOption[] {
  const parts = options.map((option) => COLUMNS.exec(option.label));
  const [column, ...others] = parts.map((m) => (m ? m[0].length - m[2].length : 0));
  if (!column || !others.length || others.some((at) => at !== column)) return options;
  return options.map((option, i) => {
    const [, label, beside] = parts[i]!;
    return { ...option, label, description: option.description ? `${beside} ${option.description}` : beside };
  });
}
