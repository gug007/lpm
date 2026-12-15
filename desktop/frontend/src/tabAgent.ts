import { agentSessionOf } from "./agentSession";
import type { TerminalInstance } from "./paneTree";
import { detectAICLI } from "./slashCommands";
import type { AICLI } from "./types";

/** The agent a tab runs: the one it was started with, else the one that said
 *  which conversation it runs, as `claude` typed into a shell or opened with
 *  `lpm run --command claude` does, until it exits back to the shell. */
export function tabAgent(t: TerminalInstance): AICLI | null {
  return detectAICLI(t.startCmd) ?? (t.agentEnded ? null : (agentSessionOf(t)?.provider ?? null));
}
