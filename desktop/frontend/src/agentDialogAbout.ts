import type { AgentDialog } from "./agentDialog";
import { SHELL_TITLE } from "./agentDialogBody";

/** What a question is about, whole: the command or the change itself, `what`,
 *  and what the agent says over it, `why`. Claude Code titles a command and
 *  describes it on the next line; Codex marks it with "$". */
export function dialogAbout(dialog: AgentDialog): { why: string[]; what: string[] } {
  const lines = [...dialog.details, ...(dialog.more ?? [])];
  const marked = lines.findIndex((line) => line.startsWith("$ "));
  const at = marked >= 0 ? marked : SHELL_TITLE.test(lines[0] ?? "") ? Math.min(2, lines.length - 1) : 0;
  return { why: lines.slice(0, at).filter((line) => !SHELL_TITLE.test(line)), what: lines.slice(at) };
}

const REASON = /^Reason:\s+/;

/** What the agent says a command it wants to run is for, null when it doesn't. */
export function commandPurpose(dialog: AgentDialog): string | null {
  const { why } = dialogAbout(dialog);
  const reason = why.findIndex((line) => REASON.test(line));
  if (reason >= 0) return why.slice(reason).join(" ").replace(REASON, "");
  return SHELL_TITLE.test(dialog.details[0] ?? "") && why.length > 0 ? why.join(" ") : null;
}
