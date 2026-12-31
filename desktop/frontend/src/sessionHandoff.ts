import { agentSessionOf, type AgentSessionProvider } from "./agentSession";
import { isClaudeTab } from "./claudeTab";
import { MACHINE } from "./machineWords";
import type { TerminalInstance } from "./paneTree";
import { parsePeerMarker, stripMarker } from "./peer/markers";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import type { PeerClient } from "./peer/usePeerState";
import { continueFromMemory } from "./terminalMemory";
import type { ProjectInfo } from "./types";

// A computer a tab's session can continue on. `project` and `root` are where
// it lands there; `reason` says why it can't go right now.
export interface HandoffTarget {
  slug: string;
  label: string;
  project?: string;
  root?: string;
  reason?: string;
  // Only the project is missing there, so adding it makes the move possible.
  addable?: boolean;
}

// The conversation a tab would carry to another computer. A Claude one goes as
// its transcript and resumes there; a Codex or OpenCode one goes as the session
// memory lpm writes from it (`byMemory`), which the agent there starts from.
export interface HandoffSession {
  provider: AgentSessionProvider;
  sessionId: string;
  byMemory: boolean;
}

// Only a Claude conversation travels as it is.
export const travelsAsMemory = (provider: string) => provider !== "claude";

export function handoffSessionOf(tab: TerminalInstance): HandoffSession | null {
  const ref = agentSessionOf(tab);
  if (!ref) return null;
  const byMemory = travelsAsMemory(ref.provider);
  if (!byMemory && !(isClaudeTab(tab) && tab.resumeCmd)) return null;
  return { provider: ref.provider, sessionId: ref.sessionId, byMemory };
}

// What a move reports: why it didn't happen, or the branch the work landed on
// and, for a conversation that moved as memory, the session it landed as.
export interface HandoffMoved {
  error?: string;
  branch: string;
  carriesOn: boolean;
  memory?: { name: string; path: string };
}

// What starts the agent anew on the other computer: the tab's own launch
// command, unless that resumed this very conversation.
export function freshAgentCommand(tab: TerminalInstance, session: HandoffSession): string {
  const start = tab.startCmd?.trim();
  return start && !start.includes(session.sessionId) ? start : session.provider;
}

// The first message of the tab that continues a conversation moved as memory.
export function movedSessionPrompt(cli: string, memory: { name: string; path: string }): string {
  return continueFromMemory(cli, memory, `This work moved here from ${MACHINE.anotherMachine} and was saved to`);
}

export const canTake = (peer: PeerClient, byMemory: boolean) =>
  !!peer.supportsHandoff && (!byMemory || !!peer.supportsHandoffMemory);

type Listed = Pick<ProjectInfo, "name" | "root" | "isRemote" | "label" | "parentName">;

// The same project on a paired computer goes by the same name there.
export function twinOn(slug: string, name: string, projects: Listed[]): Listed | undefined {
  return projects.find((p) => {
    const marker = parsePeerMarker(p.name);
    return marker?.slug === slug && marker.raw === name && !p.isRemote;
  });
}

// Where a tab of the local project `project` can continue: every paired
// computer this one connects to, the ones that can't take it saying why.
export function handoffTargets(
  project: Listed,
  projects: Listed[],
  peers: PeerClient[],
  byMemory = false,
): HandoffTarget[] {
  if (project.isRemote || parsePeerMarker(project.name)) return [];
  return peers
    .filter((peer) => peer.enabled)
    .map((peer) => {
      const row = { slug: peer.slug, label: peer.alias || peer.host };
      if (!peer.connected) return { ...row, reason: "Offline" };
      if (!canTake(peer, byMemory)) return { ...row, reason: "Needs a newer lpm" };
      const twin = twinOn(peer.slug, project.name, projects);
      if (!twin) return { ...row, reason: `${displayNameForProjectName(project.name, projects)} isn't there`, addable: true };
      return { ...row, project: twin.name, root: stripMarker(twin.root) };
    });
}

// For a tab of a paired computer's project: the project here that takes its
// session back, or why it can't.
export function handoffHome(
  project: Listed,
  projects: Listed[],
  peers: PeerClient[],
  byMemory = false,
): HandoffTarget | null {
  const marker = parsePeerMarker(project.name);
  if (!marker || project.isRemote) return null;
  const peer = peers.find((p) => p.slug === marker.slug);
  if (!peer) return null;
  const row = { slug: peer.slug, label: MACHINE.ThisMachine };
  if (!canTake(peer, byMemory) || !peer.supportsGitBring) return { ...row, reason: "Needs a newer lpm" };
  const home = projects.find((p) => p.name === marker.raw && !p.isRemote);
  if (!home) return { ...row, reason: `${marker.raw} isn't on ${MACHINE.thisMachine}` };
  return { ...row, project: home.name, root: stripMarker(project.root) };
}

// What the other computer's folder says when taking the work would lose some of
// its own (handoffland.rs): the changes or commits to settle there first.
const HAS_CHANGES = /has uncommitted changes of its own/;
const HAS_COMMITS = /^(\S+) has commits in .+ that the incoming work doesn't include/;

/** Why a move was refused over work of the project's own on `on`, null for any
 *  other failure. */
export function blockedByWork(error: string, project: string, on: string): string | null {
  if (HAS_CHANGES.test(error)) {
    return `${project} on ${on} has uncommitted changes. Commit or discard them, then try again.`;
  }
  const branch = HAS_COMMITS.exec(error)?.[1];
  return branch
    ? `${branch} in ${project} on ${on} has commits that this work doesn't include. Push or merge them, then try again.`
    : null;
}

export type HandoffPhase = "stopping" | "packing" | "sending" | "receiving" | "landing";

export function handoffPhaseText(phase: HandoffPhase, done: number, total: number): string {
  const percent = total > 0 ? ` ${Math.min(100, Math.round((done / total) * 100))}%` : "";
  switch (phase) {
    case "stopping":
      return "Pausing the agent";
    case "packing":
      return "Collecting the work";
    case "sending":
      return `Sending${percent}`;
    case "receiving":
      return `Receiving${percent}`;
    case "landing":
      return "Putting the work in place";
  }
}
