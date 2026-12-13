// `lpm focus <tab>`: put a tab on screen, found by its id or by its name in the
// project asked about, as `lpm close` finds one (terminalreveal.rs, the CLI's focus.rs).

import { AnswerTabRequest } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { revealTerminal } from "./revealTerminal";
import { useAppStore } from "./store/app";
import { matchingTabs } from "./tabClose/decide";
import { tabNamesOf, type TabNames } from "./tabClose/request";

export interface RevealTabRequest {
  project: string;
  /** A tab's id or its name. */
  tab: string;
  /** `tab` is the id of a live terminal in `project`. */
  live: boolean;
  raise: boolean;
}

interface NamedTab {
  tab: string;
  name: string;
}

export type RevealTabAnswer =
  | ({ ok: true; result: "shown"; window: "main" | "own" } & NamedTab)
  | { ok: false; result: "notFound" | "ambiguous"; tabs: NamedTab[] }
  | { ok: false; result: "notOpen" | "ownWindow" };

export async function answerReveal(request: RevealTabRequest): Promise<RevealTabAnswer> {
  const { project, tab, live, raise } = request;
  const tabs = await tabNamesOf(project);
  const found = tabs ? matchingTabs(tabs, tab) : [];
  const named = (t: TabNames): NamedTab => ({ tab: t.id, name: t.names[0] });
  const shown = async (id: string, name: string): Promise<RevealTabAnswer> => ({
    ok: true,
    result: "shown",
    tab: id,
    name,
    window: await revealTerminal(project, id, raise),
  });
  if (found.length === 1) return shown(found[0].id, found[0].names[0]);
  if (found.length > 1) return { ok: false, result: "ambiguous", tabs: found.map(named) };
  // A detached project's tabs are listed in its own window, not here.
  if (live) return shown(tab, tab);
  if (useAppStore.getState().detached.has(project)) return { ok: false, result: "ownWindow" };
  if (!tabs) return { ok: false, result: "notOpen" };
  return { ok: false, result: "notFound", tabs: tabs.map(named) };
}

export function startRevealRequests(): () => void {
  return EventsOn("reveal-tab-request", (asked: RevealTabRequest & { request: number }) => {
    answerReveal(asked)
      .then((answer) => AnswerTabRequest(asked.request, answer))
      .catch(() => {});
  });
}
