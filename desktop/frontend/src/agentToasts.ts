import type { AgentState } from "./agentStatus";
import { tabHomeName } from "./components/ProjectNameDisplay";
import { toast } from "./notifications/toast";
import type { NotificationEvent } from "./notifications/types";
import { projectAgentRows, type SidebarAgentRow } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useGlobalAgentStatus } from "./store/globalAgentStatus";
import { knownTabTitles, useTerminalTitles } from "./store/terminalTitles";
import { inUseElsewhere, listenTerminalsInUse, useTerminalsInUse } from "./terminalInUse";
import { GLOBAL_TERMINALS_KEY } from "./terminals";
import { toastProject } from "./toastProject";

type Notable = Extract<AgentState, "needs-you" | "done" | "error">;

const NOTABLE: Record<Notable, { event: NotificationEvent; kind: "warning" | "success" | "error"; verb: string }> = {
  "needs-you": { event: "agentWaiting", kind: "warning", verb: "needs you" },
  done: { event: "agentDone", kind: "success", verb: "finished" },
  error: { event: "agentError", kind: "error", verb: "hit a problem" },
};

const isNotable = (state: AgentState): state is Notable => state in NOTABLE;

export interface ProjectAgents {
  project: string;
  rows: SidebarAgentRow[];
}

export interface AgentArrival {
  project: string;
  row: SidebarAgentRow & { state: Notable };
}

export const agentToastId = (project: string, key: string) => `agent:${project}:${key}`;

/** Agents whose state changed since `seen`, which is updated in place. A state
 *  worth telling about arrives; anything else only retires the agent's toast.
 *  An agent's first sighting is where it starts from, not news: it may have
 *  been waiting since before this window was watching. */
export function agentChanges(
  seen: Map<string, AgentState>,
  projects: ProjectAgents[],
): { arrivals: AgentArrival[]; settled: string[] } {
  const arrivals: AgentArrival[] = [];
  const settled: string[] = [];
  const present = new Set<string>();
  for (const { project, rows } of projects) {
    for (const row of rows) {
      const id = agentToastId(project, row.key);
      present.add(id);
      const before = seen.get(id);
      if (before === row.state) continue;
      seen.set(id, row.state);
      if (before === undefined) continue;
      const { state } = row;
      if (isNotable(state)) arrivals.push({ project, row: { ...row, state } });
      else settled.push(id);
    }
  }
  for (const id of seen.keys()) {
    if (present.has(id)) continue;
    seen.delete(id);
    settled.push(id);
  }
  return { arrivals, settled };
}

/** Whether the tab is on screen, in this window or another. */
export const tabInUse = (project: string, terminalId: string | null) =>
  terminalId !== null &&
  (useTerminalTitles.getState().onScreenByProject[project] === terminalId || inUseElsewhere(project, terminalId));

function projectLabel(project: string): string {
  return tabHomeName(project, useAppStore.getState().projects);
}

/** A toast for an agent that needs you, finished or stopped in a tab you're not
 *  in — the in-app counterpart of the system banner. Says whether one was told. */
function announceAgent({ project, row }: AgentArrival): boolean {
  const { event, kind, verb } = NOTABLE[row.state];
  if (tabInUse(project, row.terminalId)) return false;
  const { terminalId } = row;
  toast[kind](`${row.title} ${verb}`, {
    id: agentToastId(project, row.key),
    event,
    project: toastProject(project),
    description: `${projectLabel(project)} · ${row.provider}`,
    action: terminalId
      ? { label: "Open tab", onClick: () => useAppStore.getState().focusProjectTerminal(project, terminalId) }
      : undefined,
  });
  return true;
}

/** Watches every project's agents, from the stores the sidebar reads, and
 *  toasts their news. Works off the stores directly so nothing re-renders. A
 *  toast goes once its tab is opened: the tab says the same. */
export function watchAgents(): () => void {
  const seen = new Map<string, AgentState>();
  const shown = new Map<string, { project: string; terminalId: string | null }>();
  let inputs: unknown[] = [];

  const retire = (id: string) => {
    if (shown.delete(id)) toast.dismiss(id);
  };

  const check = () => {
    const { projects, detached } = useAppStore.getState();
    const { entries } = useGlobalAgentStatus.getState();
    const { byProject: titles, onScreenByProject: onScreen } = useTerminalTitles.getState();
    const elsewhere = useTerminalsInUse.getState().byWindow;
    const next = [projects, detached, entries, titles, onScreen, elsewhere];
    if (next.every((input, i) => input === inputs[i])) return;
    inputs = next;

    const now = Date.now();
    const { arrivals, settled } = agentChanges(seen, [
      ...projects.map((p) => ({ project: p.name, rows: projectAgentRows(p, now, knownTabTitles(p.name)) })),
      {
        project: GLOBAL_TERMINALS_KEY,
        rows: projectAgentRows({ statusEntries: entries }, now, knownTabTitles(GLOBAL_TERMINALS_KEY)),
      },
    ]);
    settled.forEach(retire);
    for (const arrival of arrivals) {
      const { project, row } = arrival;
      const id = agentToastId(project, row.key);
      if (announceAgent(arrival)) shown.set(id, { project, terminalId: row.terminalId });
      else retire(id);
    }
    for (const [id, { project, terminalId }] of shown) if (tabInUse(project, terminalId)) retire(id);
  };

  check();
  const unsubscribe = [
    useAppStore.subscribe(check),
    useGlobalAgentStatus.subscribe(check),
    useTerminalTitles.subscribe(check),
    useTerminalsInUse.subscribe(check),
    listenTerminalsInUse(),
  ];
  return () => unsubscribe.forEach((stop) => stop());
}
