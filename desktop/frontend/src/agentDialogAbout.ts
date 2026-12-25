import type { AgentDialog } from "./agentDialog";

const SHELL_TITLE = /^(?:Bash|PowerShell) command$/;

/** What a question is about, whole: the command or the change itself, `what`,
 *  and what the agent says over it, `why`. Claude Code titles a command and
 *  describes it on the next line; Codex marks it with "$". */
export function dialogAbout(dialog: AgentDialog): { why: string[]; what: string[] } {
  const lines = [...dialog.details, ...(dialog.more ?? [])];
  const marked = lines.findIndex((line) => line.startsWith("$ "));
  const at = marked >= 0 ? marked : SHELL_TITLE.test(lines[0] ?? "") ? Math.min(2, lines.length - 1) : 0;
  return { why: lines.slice(0, at), what: lines.slice(at) };
}
