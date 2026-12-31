// `lpm when-done <tab,…> <prompt>`: an agent asks for a prompt to come back to
// its own tab once other tabs' agents finish their turns. It goes into Send
// later as a "done" prompt that also waits on those tabs, so the agent can end
// its turn instead of waiting in it (tab_when_done.rs, the CLI's when_done.rs).

import { derivePaneStatus, paneAgentStatus } from "../hooks/usePaneStatus";
import { projectStatusEntries, refreshStatusEntries } from "../projectStatusEntries";
import { schedulePrompt, type AfterTab } from "../store/sendLater";
import { useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";

export interface WhenDoneRequest {
  // The tab the command runs in.
  own: string;
  // The tab to wait on: its id, or its name in `project`.
  tab: string;
  // The same split at its commas, when it has any: several tabs to wait on.
  tabs?: string[];
  project: string;
  text: string;
  // Tabs `lpm run` just opened whose agent hasn't reported yet.
  starting: string[];
}

interface NamedTab {
  tab: string;
  name: string;
}

// What an agent waited on is doing. One that isn't working has finished already.
type WaitedState = "working" | "asking" | "finished";

export type WhenDoneAnswer =
  | ({ ok: true; result: "queued" | "idle"; project: string } & NamedTab)
  | { ok: true; result: "queued" | "idle"; waitsOn: (NamedTab & { project: string; state: WaitedState })[] }
  | ({ ok: false; result: "own" | "noAgent" } & NamedTab)
  | { ok: false; result: "notInTab" | "empty" }
  | { ok: false; result: "notFound" | "ambiguous"; wanted: string; tabs: NamedTab[] }
  | { ok: false; result: "failed"; error: string };

interface Located extends TerminalTargetInfo {
  project: string;
}

const named = (t: Located): NamedTab => ({ tab: t.id, name: t.label });

function everyTab(): Located[] {
  return Object.entries(useTerminalTargets.getState().byProject).flatMap(([project, tabs]) =>
    tabs.map((t) => ({ ...t, project })),
  );
}

// An id is found wherever it is; a name only in the project asked about.
export function findWatched(tabs: Located[], wanted: string, project: string): Located[] {
  const byId = tabs.filter((t) => t.id === wanted);
  if (byId.length) return byId;
  const name = wanted.trim().toLowerCase();
  return tabs.filter((t) => t.project === project && t.label.trim().toLowerCase() === name);
}

export function agentBusy(project: string, tabId: string, starting: string[]): boolean {
  return waitedState(project, tabId, starting) !== "finished";
}

function waitedState(project: string, tabId: string, starting: string[]): WaitedState {
  const state = paneAgentStatus(derivePaneStatus(projectStatusEntries(project), Date.now()), tabId)?.state;
  if (state === "needs-you") return "asking";
  return state === "working" || starting.includes(tabId) ? "working" : "finished";
}

// The tabs asked for, each once, or why one of them can't be waited on.
function watchedTabs(request: WhenDoneRequest, tabs: Located[], own: Located): Located[] | WhenDoneAnswer {
  const project = request.project || own.project;
  const several = findWatched(tabs, request.tab, project).length === 0 && (request.tabs?.length ?? 0) > 1;
  const watched = new Map<string, Located>();
  for (const wanted of several ? request.tabs! : [request.tab]) {
    const found = findWatched(tabs, wanted, project);
    if (found.length !== 1) {
      const listed = found.length ? found : tabs.filter((t) => t.project === project);
      return { ok: false, result: found.length ? "ambiguous" : "notFound", wanted, tabs: listed.map(named) };
    }
    const [tab] = found;
    if (tab.id === own.id) return { ok: false, result: "own", ...named(tab) };
    if (!tab.agent) return { ok: false, result: "noAgent", ...named(tab) };
    watched.set(tab.id, tab);
  }
  return [...watched.values()];
}

const afterTab = (t: Located): AfterTab => ({ projectName: t.project, historyKey: t.historyKey, label: t.label });

export async function answerWhenDone(request: WhenDoneRequest): Promise<WhenDoneAnswer> {
  const text = request.text.trim();
  if (!text) return { ok: false, result: "empty" };
  const tabs = everyTab();
  const own = tabs.find((t) => t.id === request.own);
  if (!own) return { ok: false, result: "notInTab" };
  const watched = watchedTabs(request, tabs, own);
  if (!Array.isArray(watched)) return watched;
  // A window that was asleep reads what its agents do before it judges one.
  const projects = [...new Set(watched.map((t) => t.project))];
  await Promise.all(projects.map((project) => refreshStatusEntries(project).catch(() => {})));
  const waits = watched.map((t) => ({
    ...named(t),
    project: t.project,
    state: waitedState(t.project, t.id, request.starting),
  }));
  const [first, ...also] = watched.filter((_, i) => waits[i].state !== "finished").map(afterTab);
  const answer = (result: "queued" | "idle"): WhenDoneAnswer =>
    watched.length > 1
      ? { ok: true, result, waitsOn: waits }
      : { ok: true, result, project: watched[0].project, ...named(watched[0]) };
  if (!first) return answer("idle");
  try {
    await schedulePrompt({
      projectName: own.project,
      historyKey: own.historyKey,
      terminalLabel: own.label,
      agent: own.agent ?? "",
      text,
      images: {},
      dueAt: Date.now(),
      kind: "done",
      repeatMs: 0,
      after: also.length ? { ...first, also } : first,
    });
  } catch (err) {
    return { ok: false, result: "failed", error: String(err) };
  }
  return answer("queued");
}
