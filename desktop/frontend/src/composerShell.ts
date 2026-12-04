// The agents whose prompt runs a message that starts with "!" as a shell
// command, and says so while it is typed: Claude Code ("shell mode"), Codex
// ("Shell mode"), Gemini CLI and OpenCode ("Shell").
const SHELL_AGENTS: ReadonlySet<string> = new Set(["claude", "codex", "gemini", "opencode"]);

/** Whether `agent`, at its prompt, runs `text` sent as it stands as a shell command. */
export function runsAsShell(agent: string | null | undefined, text: string): boolean {
  return !!agent && SHELL_AGENTS.has(agent) && text.startsWith("!");
}
