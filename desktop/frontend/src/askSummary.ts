import type { AgentDialog } from "./agentDialog";
import { commandPurpose, dialogAbout } from "./agentDialogAbout";
import { SHELL_TITLE } from "./agentDialogBody";
import { fileAsked, readDialogCode, type DialogCode } from "./agentDialogCode";
import { squeeze } from "./conversation/ask";
import { isCode } from "./conversation/diffFold";

export interface AskSummary {
  /** What the agent wants, in the chat card's words, or else what it asks. */
  title: string;
  /** The file it's about, for the title's tooltip. */
  path?: string;
  /** The lines an edit adds and removes. */
  counts?: { added: number; removed: number };
  /** Under the title: what a command is for, or the folder a file is in. */
  purpose?: string;
  folder?: string;
  /** What it's about: a command, an edit's lines, or else the screen's words. */
  command?: string;
  code?: DialogCode;
  words?: string;
  /** What the agent says about it, under it. */
  remarks: string[];
}

// The questions that only ask for a yes, so a title saying what for takes nothing away.
const GENERIC = /^(?:Do you want to proceed|Would you like to run the following command)\?$/;

/** `lines` without the remarks they end in, which the screen may have wrapped
 *  elsewhere; null when they don't end in them. */
function cutRemarks(lines: string[], remarks: string[]): string[] | null {
  const said = squeeze(remarks.join(""));
  for (let i = lines.length - 1; said && i >= 0; i--) {
    const tail = squeeze(lines.slice(i).join(""));
    if (tail === said) return lines.slice(0, i);
    if (tail.length > said.length) return null;
  }
  return null;
}

/** What a question on an agent's screen is about, told as its chat's card does,
 *  from the screen alone. */
export function askSummary(agent: string, dialog: AgentDialog): AskSummary {
  const all = [...dialog.details, ...(dialog.more ?? [])];
  const cut = cutRemarks(all, dialog.remarks ?? []);
  const lines = cut ?? all;
  const remarks = cut ? (dialog.remarks ?? []) : [];

  const code = readDialogCode(lines, dialog.question);
  if (code) {
    const at = code.path.lastIndexOf("/") + 1;
    const changed = (type: "add" | "del") => code.rows.filter((row) => isCode(row, type)).length;
    const writes = code.whole || (fileAsked(dialog.question) ?? "edit") !== "edit";
    return {
      title: `${agent} wants to ${writes ? "write" : "edit"} ${code.path.slice(at)}`,
      path: code.path,
      folder: at > 1 ? code.path.slice(0, at) : undefined,
      counts: code.whole ? undefined : { added: changed("add"), removed: changed("del") },
      code,
      remarks: [...code.after, ...remarks],
    };
  }

  const asked: AgentDialog = { ...dialog, details: lines, more: undefined };
  const { what } = dialogAbout(asked);
  if (what.length > 0 && (SHELL_TITLE.test(lines[0]) || what[0].startsWith("$ "))) {
    return {
      title: GENERIC.test(dialog.question) ? `${agent} wants to run a command` : dialog.question,
      purpose: commandPurpose(asked) ?? undefined,
      command: what.join("\n").replace(/^\$ /, ""),
      remarks,
    };
  }
  return { title: dialog.question, words: lines.join("\n") || undefined, remarks };
}
