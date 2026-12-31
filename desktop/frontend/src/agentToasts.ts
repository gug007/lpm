import type { AgentState } from "./agentStatus";
import { followAsk } from "./agentToastAsk";
import { agentToastOf, isNotable, turnRan, type Notable } from "./agentToastNews";
import { tabHomeName } from "./components/ProjectNameDisplay";
import { toast } from "./notifications/toast";
import { openAgentNews } from "./openAgentNews";
import { peerSlugOf } from "./peer/markers";
import { peerNameNow } from "./peer/route";
import { projectAgentRows, type SidebarAgentRow } from "./sidebarAgents";
import { useAgentProblems, type AgentProblem } from "./store/agentProblems";
import { useAppStore } from "./store/app";
import { useGlobalAgentStatus } from "./store/globalAgentStatus";
import { knownTabTitles, useTerminalTitles } from "./store/terminalTitles";
import { inUseElsewhere, listenTerminalsInUse, useTerminalsInUse } from "./terminalInUse";
import { GLOBAL_TERMINALS_KEY } from "./terminals";
import { toastProject } from "./toastProject";
import type { ProjectInfo, StatusEntry } from "./types";

type AgentProblems = Readonly<Record<string, AgentProblem>>;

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

/** Every project's agents, and those of the Terminals view. */
export function everyAgent(projects: ProjectInfo[], terminalEntries: StatusEntry[]): ProjectAgents[] {
  const now = Date.now();
  return [
    ...projects.map((p) => ({ project: p.name, rows: projectAgentRows(p, now, knownTabTitles(p.name)) })),
    {
      project: GLOBAL_TERMINALS_KEY,
      rows: projectAgentRows({ statusEntries: terminalEntries }, now, knownTabTitles(GLOBAL_TERMINALS_KEY)),
    },
  ];
}

/** Whether the tab is on screen, in this window or another. */
export const tabInUse = (project: string, terminalId: string | null) =>
  terminalId !== null &&
  (useTerminalTitles.getState().onScreenByProject[project] === terminalId || inUseElsewhere(project, terminalId));

function projectLabel(project: string): string {
  return tabHomeName(project, useAppStore.getState().projects);
}

interface Shown extends AgentArrival {
  ran?: number;
  question?: string;
  /** Shows it, or shows it again with what has been learned since. */
  draw: () => void;
  /** Ends the reading of its question. */
  stop?: () => void;
}

function draw({ project, row, ran, question }: Omit<Shown, "draw">, onClose: () => void) {
  const { terminalId } = row;
  const problem = terminalId ? useAgentProblems.getState().byTerminal[terminalId] : undefined;
  const slug = peerSlugOf(project);
  const { kind, title, options } = agentToastOf(
    { row, where: projectLabel(project), computer: slug && peerNameNow(slug), ran, question, problem },
    Date.now(),
  );
  toast[kind](title, {
    ...options,
    id: agentToastId(project, row.key),
    project: toastProject(project),
    action: terminalId
      ? { label: "Open tab", onClick: () => openAgentNews(project, terminalId) }
      : undefined,
    onClose,
  });
}

/** Watches every project's agents, from the stores the sidebar reads, and
 *  toasts their news for the tabs you're not in: the in-app counterpart of the
 *  system banner. Works off the stores directly so nothing re-renders. A toast
 *  goes once its tab is opened: the tab says the same. */
export function watchAgents(): () => void {
  const seen = new Map<string, AgentState>();
  const shown = new Map<string, Shown>();
  let inputs: unknown[] = [];

  const forget = (id: string): boolean => {
    shown.get(id)?.stop?.();
    return shown.delete(id);
  };
  const retire = (id: string) => {
    if (forget(id)) toast.dismiss(id);
  };

  const announce = (arrival: AgentArrival, entries: StatusEntry[] | undefined) => {
    const { project, row } = arrival;
    const { terminalId } = row;
    const id = agentToastId(project, row.key);
    if (tabInUse(project, terminalId)) return retire(id);
    forget(id);
    const mine: Shown = {
      project,
      row,
      ran: turnRan(entries?.find((entry) => entry.key === row.key)),
      draw: () => draw(mine, () => shown.get(id) === mine && forget(id)),
    };
    shown.set(id, mine);
    mine.draw();
    if (row.state !== "needs-you" || !terminalId || shown.get(id) !== mine) return;
    mine.stop = followAsk(project, terminalId, (question) => {
      if (mine.question === question) return;
      mine.question = question;
      mine.draw();
    });
  };

  const tellReasons = (now: AgentProblems, before: AgentProblems) => {
    for (const { row, draw } of shown.values()) {
      const problem = row.state === "error" && row.terminalId ? now[row.terminalId] : undefined;
      if (problem && problem !== before[row.terminalId!]) draw();
    }
  };

  const check = () => {
    const { projects, detached } = useAppStore.getState();
    const { entries } = useGlobalAgentStatus.getState();
    const { byProject: titles, onScreenByProject: onScreen } = useTerminalTitles.getState();
    const elsewhere = useTerminalsInUse.getState().byWindow;
    const next = [projects, detached, entries, titles, onScreen, elsewhere];
    if (next.every((input, i) => input === inputs[i])) return;
    inputs = next;

    const { arrivals, settled } = agentChanges(seen, everyAgent(projects, entries));
    settled.forEach(retire);
    for (const arrival of arrivals) {
      const { project } = arrival;
      announce(arrival, project === GLOBAL_TERMINALS_KEY ? entries : projects.find((p) => p.name === project)?.statusEntries);
    }
    for (const [id, { project, row }] of shown) if (tabInUse(project, row.terminalId)) retire(id);
  };

  check();
  const unsubscribe = [
    useAppStore.subscribe(check),
    useGlobalAgentStatus.subscribe(check),
    useTerminalTitles.subscribe(check),
    useTerminalsInUse.subscribe(check),
    useAgentProblems.subscribe((now, before) => tellReasons(now.byTerminal, before.byTerminal)),
    listenTerminalsInUse(),
  ];
  return () => {
    unsubscribe.forEach((stop) => stop());
    shown.forEach(({ stop }) => stop?.());
  };
}
