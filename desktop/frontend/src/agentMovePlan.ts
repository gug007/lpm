import { PAUSED_LABEL } from "./agentPause";
import { AGENT_STATE_LABEL, statusProvider } from "./agentStatus";
import { isAgentSessionProvider } from "./agentSession";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { isPeerName } from "./peer/markers";
import type { PeerClient } from "./peer/usePeerState";
import { canTake, travelsAsMemory, twinOn } from "./sessionHandoff";
import { projectAgentRows } from "./sidebarAgents";
import type { ProjectInfo } from "./types";

// Which of this computer's agents could carry on on another one, and why the
// rest stay: what the "Move agents" question lists, and what is asked again
// once it is answered.

export type MovableProject = Pick<ProjectInfo, "name" | "root" | "isRemote" | "label" | "parentName" | "statusEntries">;

export interface MovableAgent {
  project: string;
  terminalId: string;
  byMemory: boolean;
}

export interface PlannedMove extends MovableAgent {
  // The agent by its tab's name, its project's name, and what it is doing.
  title: string;
  projectLabel: string;
  state: string;
  // Why it stays: its row's few words, and a sentence of its own. Absent when
  // it goes.
  stays?: { note: string; why: string };
}

export function isMovableAgent(statusKey: string): boolean {
  return isAgentSessionProvider(statusProvider(statusKey));
}

export function movesByMemory(statusKey: string): boolean {
  return travelsAsMemory(statusProvider(statusKey));
}

// Every agent tab of this computer's own projects whose conversation could move,
// one per tab, in the order the projects are listed.
export function movableAgents(projects: Pick<ProjectInfo, "name" | "isRemote" | "statusEntries">[]): MovableAgent[] {
  const out: MovableAgent[] = [];
  const seen = new Set<string>();
  for (const project of projects) {
    if (isPeerName(project.name) || project.isRemote) continue;
    for (const entry of project.statusEntries ?? []) {
      if (!entry.paneID || seen.has(entry.paneID) || !isMovableAgent(entry.key)) continue;
      seen.add(entry.paneID);
      out.push({ project: project.name, terminalId: entry.paneID, byMemory: movesByMemory(entry.key) });
    }
  }
  return out;
}

function whyStays(
  agent: MovableAgent,
  projectLabel: string,
  projects: MovableProject[],
  peer: PeerClient | undefined,
  alias: string,
): PlannedMove["stays"] {
  if (!peer?.connected) return { note: "Stays, not connected", why: `${alias} isn't connected` };
  if (!canTake(peer, agent.byMemory))
    return { note: "Stays, older lpm there", why: `${alias} needs a newer lpm` };
  if (!twinOn(peer.slug, agent.project, projects))
    return { note: `Stays, not on ${alias}`, why: `${projectLabel} isn't on ${alias}` };
  return undefined;
}

export function planMoves(
  projects: MovableProject[],
  peer: PeerClient | undefined,
  alias: string,
  titlesOf: (project: string) => Record<string, string> | undefined = () => undefined,
): PlannedMove[] {
  const planned = movableAgents(projects).map((agent): PlannedMove => {
    const project = projects.find((p) => p.name === agent.project);
    const entries = { statusEntries: project?.statusEntries ?? [] };
    const row = projectAgentRows(entries, Date.now(), titlesOf(agent.project)).find(
      (r) => r.terminalId === agent.terminalId,
    );
    const projectLabel = displayNameForProjectName(agent.project, projects);
    const stays = whyStays(agent, projectLabel, projects, peer, alias);
    return {
      ...agent,
      title: row?.title ?? agent.project,
      projectLabel,
      state: row ? (row.pause ? PAUSED_LABEL : AGENT_STATE_LABEL[row.state]) : "",
      ...(stays && { stays }),
    };
  });
  return [...planned.filter((a) => !a.stays), ...planned.filter((a) => a.stays)];
}

export const endedWhy = (agent: PlannedMove) => `${agent.title} ended`;

// What was listed, as it stands now: an agent that ended since, or can't go any
// more, stays. One listed as staying does too, and one that wasn't listed isn't
// added, so nothing moves that the question didn't show.
export function stillPlanned(listed: PlannedMove[], now: PlannedMove[]): PlannedMove[] {
  const byTab = new Map(now.map((agent) => [agent.terminalId, agent]));
  return listed.map((agent) => {
    const current = byTab.get(agent.terminalId);
    if (!current) return { ...agent, stays: { note: "Ended", why: endedWhy(agent) } };
    return agent.stays ? { ...current, stays: agent.stays } : current;
  });
}

export function reasonsToStay(agents: PlannedMove[]): string[] {
  return [...new Set(agents.flatMap((agent) => agent.stays?.why ?? []))];
}
