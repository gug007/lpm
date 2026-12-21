import { agentProviderOfCommand, agentSessionOf } from "./agentSession";
import { isTerminalTab, type TerminalInstance } from "./paneTree";

// Which of the two a tab runs: the conversation its agent reported, or the
// command it was launched with until then. A tab whose agent was quit is a
// plain shell again.
function runs(tab: TerminalInstance, provider: "claude" | "codex"): boolean {
  if (!isTerminalTab(tab) || tab.agentEnded) return false;
  const session = agentSessionOf(tab);
  if (session) return session.provider === provider;
  return agentProviderOfCommand(tab.startCmd ?? tab.resumeCmd) === provider;
}

export function isClaudeTab(tab: TerminalInstance): boolean {
  return runs(tab, "claude");
}

export function isCodexTab(tab: TerminalInstance): boolean {
  return runs(tab, "codex");
}
