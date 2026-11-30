import { agentSessionOf, type AgentSessionProvider } from "./agentSession";
import type { TerminalInstance } from "./paneTree";
import { memoryInvocation } from "./terminalMemory";
import { AI_CLI_OPTIONS, type AICLI } from "./types";

// A conversation another agent can continue: a Claude or Codex one, whose
// transcript lpm reads to write the session memory the next agent starts from.
export interface HandoffSource {
  provider: AgentSessionProvider;
  sessionId: string;
  // The conversation's own title, which names a new memory session.
  title?: string;
  // The memory session the tab already works under, which gets the entry.
  session?: string;
}

export interface SavedHandoff {
  name: string;
  path: string;
}

export function handoffSourceOf(tab: TerminalInstance): HandoffSource | null {
  const ref = agentSessionOf(tab);
  if (!ref) return null;
  return {
    ...ref,
    title: tab.sessionTitle?.trim() || undefined,
    session: tab.memory?.session,
  };
}

// Every agent lpm starts but the one the conversation is in, in the launch
// picker's order.
export function otherAgents(provider: string): AICLI[] {
  return AI_CLI_OPTIONS.map((o) => o.value).filter((cli) => cli !== provider);
}

export function agentName(cli: string): string {
  return AI_CLI_OPTIONS.find((o) => o.value === cli)?.label ?? cli;
}

// The new agent's first message: the session by name for the lpm-memory skill,
// and by path for an agent that doesn't have the skill.
export function handoffPrompt(agent: AICLI, from: string, saved: SavedHandoff): string {
  return (
    `${memoryInvocation(agent, saved.name).trimEnd()} ` +
    `This work was handed over from ${agentName(from)} and saved to ${saved.path}. ` +
    "Read it, then continue from its Current state and newest timeline entry."
  );
}
