import { agentSessionOf } from "./agentSession";
import type { TerminalInstance } from "./paneTree";
import { isPeerName } from "./peer/markers";
import { detectAICLI } from "./slashCommands";

/** The agent a tab runs: the one it was started with, else the one that said
 *  which conversation it runs, as `claude` typed into a shell does, until it
 *  exits back to the shell, else the one its opening command launched, as
 *  `lpm run --command claude` does, which has yet to say. A paired
 *  computer's tab runs what that computer says: it keeps naming a conversation
 *  whose agent exited, so the conversation alone doesn't tell. */
export function tabAgent(t: TerminalInstance): string | null {
  const started = detectAICLI(t.startCmd);
  if (started) return started;
  if (isPeerName(t.id)) return t.hostCli ?? null;
  return t.agentEnded ? null : (agentSessionOf(t)?.provider ?? t.launchedCli ?? null);
}
