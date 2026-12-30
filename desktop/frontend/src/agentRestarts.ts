import { paneIsBusy } from "./agentStatus";
import { peerSlugOf } from "./peer/markers";
import { knownStatusEntries, onStatusEntriesChange } from "./projectStatusEntries";
import { useAppStore } from "./store/app";
import { agentTargets, terminalTarget, useTerminalTargets } from "./store/terminalTargets";

// Agents run again in their own tabs, with the same chats, so they read what
// changed in their settings. Each project's view restarts its own tabs; whoever
// asks, from any project, goes through here.

export interface RunningAgent {
  project: string;
  id: string;
  // The agent CLI in the tab.
  agent: string;
}

type RestartAgent = (terminalId: string, agent: string) => unknown;

// An agent that ends one turn and starts the next at once (a queued message, a
// background task reporting back) isn't done in between.
const SETTLE_MS = 3000;

const restarters = new Map<string, RestartAgent>();
const waiting = new Map<string, { agent: RunningAgent; settling?: ReturnType<typeof setTimeout> }>();
let stopWatching: (() => void) | null = null;

export function registerProjectRestart(project: string, restart: RestartAgent | null): void {
  if (restart) restarters.set(project, restart);
  else restarters.delete(project);
}

/** The agents of these CLIs running in `project`, or `everywhere` on its computer. */
export function runningAgents(project: string, clis: readonly string[], everywhere: boolean): RunningAgent[] {
  const { projects } = useAppStore.getState();
  const overSsh = (name: string) => projects.some((p) => p.name === name && p.isRemote);
  const reached = (name: string) =>
    everywhere ? peerSlugOf(name) === peerSlugOf(project) && !overSsh(name) : name === project;
  return Object.entries(useTerminalTargets.getState().byProject)
    .filter(([name]) => reached(name))
    .flatMap(([name, targets]) =>
      agentTargets(targets)
        .filter((t) => clis.includes(t.agent!))
        .map((t) => ({ project: name, id: t.id, agent: t.agent! })),
    );
}

/** Whether it is on a task, stopped on a question included, or may be. */
export function isMidTurn({ project, id }: RunningAgent): boolean {
  const entries = knownStatusEntries(project);
  return !entries || paneIsBusy(entries, id);
}

function run({ project, id, agent }: RunningAgent) {
  const tab = terminalTarget(id);
  if (tab && !tab.ended) void restarters.get(project)?.(id, agent);
}

function letGo(id: string) {
  clearTimeout(waiting.get(id)?.settling);
  waiting.delete(id);
  if (waiting.size > 0) return;
  stopWatching?.();
  stopWatching = null;
}

function check() {
  for (const [id, wait] of [...waiting]) {
    if (!terminalTarget(id)) letGo(id);
    else if (isMidTurn(wait.agent)) {
      clearTimeout(wait.settling);
      wait.settling = undefined;
    } else {
      wait.settling ??= setTimeout(() => {
        letGo(id);
        run(wait.agent);
      }, SETTLE_MS);
    }
  }
}

/** Restarts each agent, one in the middle of a turn once that turn is over. */
export function restartAgents(agents: readonly RunningAgent[]): void {
  for (const agent of agents) {
    if (!isMidTurn(agent)) run(agent);
    else if (!waiting.has(agent.id)) waiting.set(agent.id, { agent });
  }
  if (waiting.size > 0) stopWatching ??= onStatusEntriesChange(check);
}

/** The same for the agent in one tab, if one runs there. */
export function restartTabAgent(project: string, id: string): void {
  const tab = terminalTarget(id);
  if (tab?.agent && !tab.ended) restartAgents([{ project, id, agent: tab.agent }]);
}
