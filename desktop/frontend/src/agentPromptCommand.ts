import { isWindows } from "./platform";
import { promptSlot } from "./promptSlot";
import { shellQuote } from "./terminal-io";

// `cmd` with its agent started on `prompt`, in place of a task it brings of its
// own, for a terminal to run. On Windows the terminal is Git Bash,
// which rewrites an argument that looks like a POSIX path (`/init`,
// `/review the diff`) into a path under the Git install when it starts the
// native CLI, so a slash command is excluded from that rewrite. Only that word:
// the agent inherits the setting, and its own commands still need the rewrite.
export function agentPromptCommand(cmd: string, prompt: string, win = isWindows): string {
  const slot = promptSlot(cmd) ?? { start: cmd.length, end: cmd.length, lead: " " };
  const command = `${cmd.slice(0, slot.start)}${slot.lead}${shellQuote(prompt)}${cmd.slice(slot.end)}`;
  const word = /^\/\S*/.exec(prompt)?.[0];
  if (!win || !word || word.length < 2 || word.slice(1).includes("/")) return command;
  return `MSYS2_ARG_CONV_EXCL=${shellQuote(word)} ${command}`;
}
