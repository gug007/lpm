import { PeerState } from "../bridge/commands";
import { endedWhy, movableAgents, planMoves, reasonsToStay, stillPlanned, type PlannedMove } from "./agentMovePlan";
import type { PeerStateShape } from "./peer/usePeerState";
import { toast } from "./notifications/toast";
import { plural } from "./projectArchive";
import { useAppStore } from "./store/app";
import { knownTabTitles } from "./store/terminalTitles";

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

// One agent, from its sidebar row: says why it stayed when nothing was tried.
export async function moveAgent(projectName: string, terminalId: string, slug: string): Promise<void> {
  const outcome = await requestMove(projectName, terminalId, slug);
  if (!outcome.moved && outcome.reason) toast(`This agent stays: ${outcome.reason}`);
}

async function planNow(slug: string, alias: string): Promise<PlannedMove[]> {
  const state = (await PeerState().catch(() => null)) as PeerStateShape | null;
  const peer = state?.peers?.find((p) => p.slug === slug);
  return planMoves(useAppStore.getState().projects, peer, alias, knownTabTitles);
}

const staysToast = (alias: string, agents: PlannedMove[]) =>
  toast(`No agents can move to ${alias}`, { description: reasonsToStay(agents).join(". ") || undefined });

// What "Move agents" would do now, to ask about first. Null when nothing could
// go, which it says instead.
export async function askToMoveAgents(slug: string, alias: string): Promise<PlannedMove[] | null> {
  const plan = await planNow(slug, alias);
  if (plan.some((agent) => !agent.stays)) return plan;
  if (plan.length === 0) toast(`No agents to move to ${alias}`);
  else staysToast(alias, plan);
  return null;
}

// The agents of `listed` that can still go, one after another: each move stops a
// terminal and lands work, and two from one project land in the same folder.
export async function moveListedAgents(slug: string, alias: string, listed: PlannedMove[]): Promise<void> {
  const plan = stillPlanned(listed, await planNow(slug, alias));
  const going = plan.filter((agent) => !agent.stays);
  if (going.length === 0) return void staysToast(alias, plan);
  const asked = listed.filter((agent) => !agent.stays);
  const reasons = new Set(reasonsToStay(plan.filter((_, i) => !listed[i].stays)));
  let moved = 0;
  for (const agent of going) {
    const running = movableAgents(useAppStore.getState().projects);
    if (!running.some((a) => a.terminalId === agent.terminalId)) {
      reasons.add(endedWhy(agent));
      continue;
    }
    const outcome = await requestMove(agent.project, agent.terminalId, slug);
    if (outcome.moved) moved++;
    else if (outcome.reason) reasons.add(outcome.reason);
  }
  if (moved === asked.length) toast.success(`Moved ${plural(moved, "agent")} to ${alias}`);
  else
    toast(`Moved ${moved} of ${plural(asked.length, "agent")} to ${alias}`, {
      description: [...reasons].join(". ") || undefined,
    });
}
