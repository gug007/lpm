import { LIMIT_TONE, type AgentLimit } from "./agentLimit";
import { PAUSED_TONE, type AgentPause } from "./agentPause";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE, agentStateOf, providerMeta, statusProvider, type AgentState } from "./agentStatus";
import { agentStatusOf } from "./hooks/usePaneStatus";
import { withoutForkSuffix } from "./paneTree";
import type { AgentProblem } from "./store/agentProblems";
import { byUrgency, foldByPane, paneHoldsError } from "./statusByPane";
import type { ProjectInfo, StatusEntry } from "./types";

/** One agent of a project, as the sidebar lists it under the project's row. */
export interface SidebarAgentRow {
  key: string;
  state: AgentState;
  /** What the agent's terminal tab is called. Falls back to the agent's own
   *  name for a project this window has never opened, which is the only place
   *  tab names come from. */
  title: string;
  /** "Claude Code", "Codex" — whichever agent reported the status. */
  provider: string;
  terminalId: string | null;
  /** Millis: what the row's reading counts from — the turn's start for work
   *  running or finished, the state's own start for a wait. Null when the turn
   *  was never seen starting, so how long it ran is unknowable. */
  since: number | null;
  /** Millis: set once the turn ended, freezing the reading at how long the work
   *  took instead of counting on past it. */
  until?: number;
  /** What the further agents reporting on this row's tab are doing, folded into
   *  it. A tab holds one agent, so this is empty — unless a split runs two in one
   *  tab, or an agent launched another that reports under the tab it borrowed. */
  shared: AgentState[];
  /** Whether this tab holds a problem, its own or one folded behind it. A
   *  question outranks a problem, so `state` alone would lose an error sitting
   *  behind a wait — and the project row above speaks only for problems. */
  holdsError: boolean;
  /** Every status the row stands for, its own and the ones folded into it —
   *  what archiving the row takes away. */
  keys: string[];
  /** Millis: when the user last opened this finished agent, for a row kept
   *  after that as seen (sidebarSeenAgents.ts). Absent on every other row. */
  seenAt?: number;
  /** Set while the row's working turn sits paused (agentPause.ts). */
  pause?: AgentPause;
  /** Whether the row's tab is pinned. Absent where that isn't known: a project
   *  not open in this window. */
  pinned?: boolean;
  /** Set on a pinned tab the sidebar keeps with nothing to report: its agent
   *  waits for a prompt, was quit, or hasn't started because its project isn't
   *  open yet. */
  quiet?: PinnedQuiet;
  /** On a forked session: its number among the forks of its conversation. */
  fork?: number;
  /** Set on a finished agent with something scheduled, which it will start on by
   *  itself while its tab is open. */
  scheduled?: boolean;
  /** Set on an agent stopped by its plan's limit rather than by an error. */
  limit?: AgentLimit;
}

export type PinnedQuiet = "idle" | "ended" | "closed";

/** How a quiet pinned row reads: its state, its tooltip, and the word beside
 *  its pin. */
export const PINNED_QUIET: Record<PinnedQuiet, { state: string; title: string; tag?: string }> = {
  idle: { state: AGENT_STATE_LABEL.idle, title: "Pinned, nothing running" },
  ended: { state: "Agent exited", title: "Pinned, its agent was quit", tag: "exited" },
  closed: { state: "Not started", title: "Pinned, starts when its project opens", tag: "not started" },
};

/** How an agent's name wears its state. Empty for one that is idle or already
 *  looked at, which reads as the rest of its list does. */
export function agentNameTone(agent: Pick<SidebarAgentRow, "state" | "seenAt" | "pause" | "limit">): string {
  if (agent.seenAt !== undefined || agent.state === "idle") return "";
  if (agent.limit && agent.state === "error") return LIMIT_TONE;
  return agent.pause ? PAUSED_TONE : AGENT_STATE_TONE[agent.state];
}

/** `rows` with what is known of their tabs beside the agents' statuses: which
 *  fork of a conversation each is, by the number its tab shows, which of the
 *  finished ones will start again by themselves, and which of the stopped ones
 *  only ran out of their plan. */
export function withTabFacts(
  rows: SidebarAgentRow[],
  forks: Record<string, number> | undefined,
  scheduledPanes: readonly string[] | undefined,
  problems: Readonly<Record<string, AgentProblem>> = {},
): SidebarAgentRow[] {
  if (!forks && !scheduledPanes?.length && !rows.some((row) => row.holdsError)) return rows;
  return rows.map((row) => {
    const id = row.terminalId;
    const fork = id ? forks?.[id] : undefined;
    const scheduled = id !== null && row.state === "done" && !!scheduledPanes?.includes(id);
    const limit = id && row.holdsError ? problems[id]?.limit : undefined;
    return fork || scheduled || limit
      ? { ...row, ...(fork && { fork }), ...(scheduled && { scheduled }), ...(limit && { limit }) }
      : row;
  });
}

/** An agent's name as it reads behind its fork mark, or on its own without one. */
export function agentName(agent: Pick<SidebarAgentRow, "title" | "fork">): string {
  return agent.fork ? withoutForkSuffix(agent.title) : agent.title;
}

/** The colour of what stands beside an agent's name, which can't shimmer with it. */
export function agentMarkTone(agent: Pick<SidebarAgentRow, "state" | "seenAt" | "pause" | "limit">): string {
  return agent.state === "working" && !agent.pause ? "" : agentNameTone(agent);
}

/** Whether one of these rows is the tab on screen. That row then carries the
 *  selection, and the project's row above it doesn't. */
export function agentOnScreen(rows: readonly SidebarAgentRow[], terminalId: string | null | undefined): boolean {
  return terminalId != null && rows.some((r) => r.terminalId === terminalId);
}

/** Where a tab sits in its project's strip, for ordering rows the way it reads.
 *  A tab this window can't name trails behind the rest. */
export function tabRankIn(tabTitles: Record<string, string>): (paneID: string | null | undefined) => number {
  // Keyed in tab order by whoever publishes them (see store/terminalTitles).
  const tabOrder = Object.keys(tabTitles);
  return (paneID) => {
    const idx = tabOrder.indexOf(paneID ?? "");
    return idx < 0 ? tabOrder.length : idx;
  };
}

/** Every agent a project has going, in the order the sidebar lists them: the
 *  order their tabs sit in above, so the list reads as the tab strip does.
 *  Agents in a tab this window can't name — a project it never opened — have no
 *  place in that order and trail behind, most urgent first.
 *
 *  One line per tab, not per reporting agent. Several agents can report on one
 *  tab — a split running two, or one that shelled out to another, which borrows
 *  the tab's pane id and would otherwise open a second line under the same name.
 *  The most urgent of them speaks for the tab and the rest are counted on it, so
 *  a tab genuinely running two is still readable as two. An agent reporting
 *  against no tab at all (`lpm set-status` leaves `--pane` optional) is nobody's
 *  duplicate and always keeps its own line. */
export function projectAgentRows(
  project: Pick<ProjectInfo, "statusEntries">,
  now: number,
  tabTitles: Record<string, string> = {},
  // Names by status key for agents whose tab is gone (pastTabNames.ts).
  pastNames: Record<string, string> = {},
): SidebarAgentRow[] {
  const rank = tabRankIn(tabTitles);
  const tabRank = (entry: StatusEntry) => rank(entry.paneID);
  // Sorted this way, one tab's agents are adjacent and its most urgent comes
  // first, which is what `foldByPane` folds the rest into.
  const sorted = [...(project.statusEntries ?? [])].sort(
    (a, b) => tabRank(a) - tabRank(b) || byUrgency(a, b),
  );
  return foldByPane(sorted).map((held) => {
    const { entry, folded } = held;
    const provider = providerMeta(statusProvider(entry.key)).label;
    // Null for a status nothing acts on — an idle agent has no turn to time.
    const turn = agentStatusOf(entry, now);
    return {
      key: entry.key,
      state: agentStateOf(entry.value),
      title: tabTitles[entry.paneID ?? ""] || (!entry.paneID && (pastNames[entry.key] || entry.tab)) || provider,
      provider,
      terminalId: entry.paneID || null,
      since: turn?.since ?? null,
      until: turn?.until,
      shared: folded.map((e) => agentStateOf(e.value)),
      holdsError: paneHoldsError(held),
      keys: [entry.key, ...folded.map((e) => e.key)],
      ...(turn?.pause && { pause: turn.pause }),
    };
  });
}

/** The one agent the project row itself speaks for — only a problem gets a word
 *  up there. A wait shows in the row's amber name and in the rows underneath. */
export function sidebarProjectAlert(agents: SidebarAgentRow[]): SidebarAgentRow | null {
  // Not `agents[0]`: the rows sit in tab order, so the first of them says
  // nothing about which agent needs a word up here. And not `state`, which a
  // wait on the same tab outranks — a problem still gets its word. A used-up
  // plan breaks nothing, so it speaks only where no problem does.
  const stopped = agents.filter((agent) => agent.holdsError);
  return stopped.find((agent) => !agent.limit) ?? stopped[0] ?? null;
}

// An agent mid-task, or stopped on a question, is working from the files it read.
export function agentBusy(project: Pick<ProjectInfo, "statusEntries">): boolean {
  return projectAgentRows(project, Date.now()).some(
    (row) => row.state === "working" || row.state === "needs-you",
  );
}
