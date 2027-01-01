import { AgentForkTitle, AgentSessionTitle } from "../../../bridge/commands";
import type { AgentSessionRef } from "../../agentSession";
import type { TabFork, TerminalInstance } from "../../paneTree";

export interface FoundTitle {
  title: string;
  /** The tab's fork with its name noted, when that changed. */
  forkOf?: TabFork;
}

const cleaned = (title: unknown) => (typeof title === "string" && title.trim() ? title.trim() : undefined);

/** A fork nothing was asked in yet, as far as is known. */
export const awaitsForkName = (tab: TerminalInstance) => !!tab.forkOf && !tab.forkOf.asked;

/** What a tab goes by: its agent's name for the conversation, or for a fork,
 *  which shares that name, the first thing asked in it. A name the agent takes
 *  on after that, as Claude's /rename gives it, wins again. */
export async function lookUpSessionTitle(
  projectName: string,
  tab: TerminalInstance,
  { provider, sessionId }: AgentSessionRef,
): Promise<FoundTitle | null> {
  const fork = tab.forkOf;
  const agents = cleaned(await AgentSessionTitle(projectName, provider, sessionId));
  if (!fork || (fork.asked && fork.asked.session !== sessionId)) return agents ? { title: agents } : null;
  if (fork.asked) {
    const { title, over } = fork.asked;
    if (!agents || agents === over) return { title };
    return over ? { title: agents } : { title, forkOf: { ...fork, asked: { ...fork.asked, over: agents } } };
  }
  const title = cleaned(await AgentForkTitle(projectName, provider, sessionId, fork.at).catch(() => null));
  if (!title) return agents ? { title: agents } : null;
  return { title, forkOf: { ...fork, asked: { title, session: sessionId, ...(agents && { over: agents }) } } };
}
