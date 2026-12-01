// `lpm when-done <tab> <prompt>`: an agent asks for a prompt to come back to
// its own tab once another tab's agent finishes its turn. It goes into Send
// later as a "done" prompt that also waits on that tab, so the agent can end
// its turn instead of waiting in it (tab_when_done.rs, the CLI's when_done.rs).

import { derivePaneStatus, paneAgentStatus } from "../hooks/usePaneStatus";
import { projectStatusEntries, refreshStatusEntries } from "../projectStatusEntries";
import { schedulePrompt } from "../store/sendLater";
import { useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";

export interface WhenDoneRequest {
  // The tab the command runs in.
  own: string;
  // The tab to wait on: its id, or its name in `project`.
  tab: string;
  project: string;
  text: string;
  // Tabs `lpm run` just opened whose agent hasn't reported yet.
  starting: string[];
}

interface NamedTab {
  tab: string;
  name: string;
}

export type WhenDoneAnswer =
  | ({ ok: true; result: "queued" | "idle"; project: string } & NamedTab)
  | ({ ok: false; result: "own" | "noAgent" } & NamedTab)
  | { ok: false; result: "notInTab" | "empty" }
  | { ok: false; result: "notFound" | "ambiguous"; tabs: NamedTab[] }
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
  const state = paneAgentStatus(derivePaneStatus(projectStatusEntries(project), Date.now()), tabId)?.state;
  return state === "working" || state === "needs-you" || starting.includes(tabId);
}

export async function answerWhenDone(request: WhenDoneRequest): Promise<WhenDoneAnswer> {
  const text = request.text.trim();
  if (!text) return { ok: false, result: "empty" };
  const tabs = everyTab();
  const own = tabs.find((t) => t.id === request.own);
  if (!own) return { ok: false, result: "notInTab" };
  const found = findWatched(tabs, request.tab, request.project || own.project);
  if (found.length !== 1) {
    const listed = found.length ? found : tabs.filter((t) => t.project === (request.project || own.project));
    return { ok: false, result: found.length ? "ambiguous" : "notFound", tabs: listed.map(named) };
  }
  const watched = found[0];
  if (watched.id === own.id) return { ok: false, result: "own", ...named(watched) };
  if (!watched.agent) return { ok: false, result: "noAgent", ...named(watched) };
  // A window that was asleep reads what its agents do before it judges one.
  await refreshStatusEntries(watched.project).catch(() => {});
  if (!agentBusy(watched.project, watched.id, request.starting)) {
    return { ok: true, result: "idle", project: watched.project, ...named(watched) };
  }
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
      after: { projectName: watched.project, historyKey: watched.historyKey, label: watched.label },
    });
  } catch (err) {
    return { ok: false, result: "failed", error: String(err) };
  }
  return { ok: true, result: "queued", project: watched.project, ...named(watched) };
}
