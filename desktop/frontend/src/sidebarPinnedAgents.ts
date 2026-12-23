import { providerMeta } from "./agentStatus";
import type { SidebarAgentRow } from "./sidebarAgents";
import { detectAICLI } from "./slashCommands";
import type { TerminalTargetInfo } from "./store/terminalTargets";
import { collectPersistedTabs, getProjectTerminals, type PersistedPaneNode } from "./terminals";
import type { ProjectTab } from "./types";

/** A pinned tab that runs an agent. */
export type PinnedAgentTab = Omit<ProjectTab, "pinned">;

/** What `sidebarAgentRows` needs to list a project's pinned tabs. */
export interface PinnedTabs {
  tabs: readonly PinnedAgentTab[];
  /** Whether `tabs` are the project's live ones, with terminals. */
  live: boolean;
  /** The setting: a pinned tab keeps its row with nothing to report. */
  keep: boolean;
}

const fromSavedTree = new WeakMap<PersistedPaneNode, PinnedAgentTab[]>();

function savedPinnedTabs(panes: PersistedPaneNode | undefined): PinnedAgentTab[] {
  if (!panes) return [];
  let tabs = fromSavedTree.get(panes);
  if (!tabs) {
    tabs = collectPersistedTabs(panes).flatMap((t, i) => {
      const cli = detectAICLI(t.startCmd);
      if (t.pinned !== true || !cli) return [];
      return [{ id: null, key: t.historyKey ?? `${i}`, title: t.sessionTitle || t.label, cli, ended: t.agentEnded === true }];
    });
    fromSavedTree.set(panes, tabs);
  }
  return tabs;
}

/** The tabs its own computer says an agent quit in. One that quit before the
 *  project opened here never says so to this window. */
export const quitTabs = (hosted: readonly ProjectTab[] | undefined): Set<string | null> =>
  new Set(hosted?.flatMap((t) => (t.ended ? [t.id] : [])));

/** A project's pinned agent tabs: the live ones its open tab strip publishes
 *  (`targets`), else those the connected computer it's on listed (`hosted`),
 *  else those its saved tabs list. */
export function pinnedAgentTabsOf(
  project: string,
  targets: readonly TerminalTargetInfo[] | undefined,
  hosted?: readonly ProjectTab[],
): Pick<PinnedTabs, "tabs" | "live"> {
  if (!targets && hosted) {
    return { tabs: hosted.filter((t) => t.pinned && t.cli), live: hosted.some((t) => t.id !== null && t.cli) };
  }
  if (!targets) return { tabs: savedPinnedTabs(getProjectTerminals(project).panes), live: false };
  const quit = quitTabs(hosted);
  const tabs = targets.flatMap((t) =>
    t.pinned && t.agent
      ? [{ id: t.id, key: t.historyKey, title: t.label, cli: t.agent, ended: t.ended === true || quit.has(t.id) }]
      : [],
  );
  return { tabs, live: true };
}

function markRow(row: SidebarAgentRow, tab: PinnedAgentTab | undefined, keep: boolean): SidebarAgentRow {
  if (!tab) return { ...row, pinned: false };
  const quiet = keep && row.state === "idle" && row.seenAt === undefined;
  return { ...row, pinned: true, ...(quiet && { quiet: tab.ended ? "ended" : "idle" }) };
}

function quietRow(tab: PinnedAgentTab): SidebarAgentRow {
  return {
    key: `pinned:${tab.key}`,
    state: "idle",
    title: tab.title,
    provider: providerMeta(tab.cli).label,
    terminalId: tab.id,
    since: null,
    shared: [],
    holdsError: false,
    keys: [],
    pinned: true,
    quiet: tab.id === null ? "closed" : tab.ended ? "ended" : "idle",
  };
}

/** `rows` with their pinned tabs marked, followed, when `keep` is on, by a row
 *  for every pinned tab with nothing to report. Pins are only known for a live
 *  project; a saved tab has no terminal, so one is matched to a row by name. */
export function withPinnedTabs(rows: SidebarAgentRow[], { tabs, live, keep }: PinnedTabs): SidebarAgentRow[] {
  const byId = new Map(tabs.flatMap((t) => (t.id ? [[t.id, t] as const] : [])));
  const marked = live ? rows.map((r) => markRow(r, r.terminalId ? byId.get(r.terminalId) : undefined, keep)) : rows;
  if (!keep || tabs.length === 0) return marked;
  const listedIds = new Set(rows.flatMap((r) => (r.terminalId ? [r.terminalId] : [])));
  const listedTitles = new Set(rows.map((r) => r.title));
  const quiet = tabs.filter((t) => (t.id ? !listedIds.has(t.id) : !listedTitles.has(t.title))).map(quietRow);
  return quiet.length > 0 ? [...marked, ...quiet] : marked;
}

const NONE: SidebarAgentRow[] = [];
const keptOnly = new WeakMap<SidebarAgentRow[], SidebarAgentRow[]>();

/** Which of a project's rows show under it. Folding hides all but the pinned
 *  tabs the sidebar keeps, so a project whose rows are all kept can't fold.
 *  `showsAll` says every row is listed. */
export function foldAgentRows(
  rows: SidebarAgentRow[],
  collapsed: boolean,
  keep: boolean,
): { canExpand: boolean; expanded: boolean; listed: SidebarAgentRow[]; showsAll: boolean } {
  const kept = (r: SidebarAgentRow) => keep && r.pinned === true;
  const canExpand = rows.some((r) => !kept(r));
  const expanded = canExpand && !collapsed;
  let listed = rows;
  if (!expanded) {
    // The same list for the same rows, so the memoized rows below don't re-render.
    listed = keep ? (keptOnly.get(rows) ?? rows.filter(kept)) : NONE;
    if (keep) keptOnly.set(rows, listed);
  }
  return { canExpand, expanded, listed, showsAll: listed.length > 0 && listed.length === rows.length };
}
