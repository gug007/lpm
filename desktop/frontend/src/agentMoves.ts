import { PeerState } from "../bridge/commands";
import { isAgentSessionProvider } from "./agentSession";
import { statusProvider } from "./agentStatus";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { isPeerName } from "./peer/markers";
import type { PeerStateShape } from "./peer/usePeerState";
import { toast } from "./notifications/toast";
import { plural } from "./projectArchive";
import { canTake, travelsAsMemory, twinOn } from "./sessionHandoff";
import { useAppStore } from "./store/app";
import type { ProjectInfo } from "./types";

// Moving an agent's session to another computer ("Continue on") from outside
// its tab: one agent from its sidebar row, or every agent before this computer
// closes. The tab's own view does the move; this asks it and hears how it went.

export interface MoveOutcome {
  moved: boolean;
  // Why it stayed, where nothing was tried: no conversation yet, or a computer
  // that can't take it. A move that was tried says why it failed itself.
  reason?: string;
}

// A tab's project opens before its view can take the request.
const OPEN_WAIT_MS = 20_000;

export function isMovableAgent(statusKey: string): boolean {
  return isAgentSessionProvider(statusProvider(statusKey));
}

export function movesByMemory(statusKey: string): boolean {
  return travelsAsMemory(statusProvider(statusKey));
}

const waiting = new Map<string, { settle: (outcome: MoveOutcome) => void; timer: ReturnType<typeof setTimeout> }>();

// The tab's view took the request: the move may now take as long as it needs.
export function moveStarted(terminalId: string): void {
  const entry = waiting.get(terminalId);
  if (entry) clearTimeout(entry.timer);
}

export function moveSettled(terminalId: string, outcome: MoveOutcome): void {
  const entry = waiting.get(terminalId);
  if (!entry) return;
  clearTimeout(entry.timer);
  waiting.delete(terminalId);
  entry.settle(outcome);
}

// Asks the view holding `terminalId`, mounting its project if need be, to move
// its session to the paired computer `slug` (or, for a paired computer's tab,
// to bring it here).
export function requestMove(projectName: string, terminalId: string, slug: string): Promise<MoveOutcome> {
  waiting.get(terminalId)?.settle({ moved: false });
  return new Promise((settle) => {
    const timer = setTimeout(
      () => moveSettled(terminalId, { moved: false, reason: "its tab didn't open" }),
      OPEN_WAIT_MS,
    );
    waiting.set(terminalId, { settle, timer });
    useAppStore.getState().triggerRemoteTerminalOp(projectName, "continueOn", terminalId, slug, []);
  });
}

export interface MovableAgent {
  project: string;
  terminalId: string;
  byMemory: boolean;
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

// One agent, from its sidebar row: says why it stayed when nothing was tried.
export async function moveAgent(projectName: string, terminalId: string, slug: string): Promise<void> {
  const outcome = await requestMove(projectName, terminalId, slug);
  if (!outcome.moved && outcome.reason) toast(`This agent stays: ${outcome.reason}`);
}

// Every agent on this computer to `slug`, one after another: each move stops a
// terminal and lands work, and two from one project land in the same folder.
export async function moveAllAgents(slug: string, alias: string): Promise<void> {
  const projects = useAppStore.getState().projects;
  const all = movableAgents(projects);
  if (all.length === 0) {
    toast(`No agents to move to ${alias}`);
    return;
  }
  const peer = ((await PeerState().catch(() => null)) as PeerStateShape | null)?.peers?.find((p) => p.slug === slug);
  const reasons = new Set<string>();
  const agents = all.filter((agent) => {
    if (!peer || !canTake(peer, agent.byMemory)) {
      reasons.add(`${alias} needs a newer lpm`);
      return false;
    }
    if (twinOn(slug, agent.project, projects)) return true;
    reasons.add(`${displayNameForProjectName(agent.project, projects)} isn't on ${alias}`);
    return false;
  });
  let moved = 0;
  for (const agent of agents) {
    const outcome = await requestMove(agent.project, agent.terminalId, slug);
    if (outcome.moved) moved++;
    else if (outcome.reason) reasons.add(outcome.reason);
  }
  const description = [...reasons].join(". ") || undefined;
  if (moved === all.length) toast.success(`Moved ${plural(moved, "agent")} to ${alias}`);
  else toast(`Moved ${moved} of ${plural(all.length, "agent")} to ${alias}`, { description });
}
