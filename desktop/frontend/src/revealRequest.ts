// `lpm focus <tab>`: put a tab on screen, found by its id or by its name in the
// project asked about, as `lpm close` finds one (terminalreveal.rs, the CLI's focus.rs).

import { AnswerTabRequest } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { revealTerminal } from "./revealTerminal";
import { matchingTabs, namedTab } from "./tabClose/decide";
import type { NamedTab } from "./tabClose/request";
import { tabNamesOf } from "./tabNames";

export interface RevealTabRequest {
  project: string;
  /** A tab's id or its name. */
  tab: string;
  /** `tab` is the id of a live terminal in `project`. */
  live: boolean;
  raise: boolean;
}

export type RevealTabAnswer =
  | ({ ok: true; result: "shown"; window: "main" | "own" } & NamedTab)
  | { ok: false; result: "notFound" | "ambiguous"; tabs: NamedTab[] }
  | { ok: false; result: "notOpen" };

export async function answerReveal(request: RevealTabRequest): Promise<RevealTabAnswer> {
  const { project, tab, live, raise } = request;
  const tabs = await tabNamesOf(project);
  const found = tabs ? matchingTabs(tabs, tab) : [];
  const shown = async (named: NamedTab): Promise<RevealTabAnswer> => ({
    ok: true,
    result: "shown",
    ...named,
    window: await revealTerminal(project, named.tab, raise),
  });
  if (found.length === 1) return shown(namedTab(found[0]));
  if (found.length > 1) return { ok: false, result: "ambiguous", tabs: found.map(namedTab) };
  if (live) return shown({ tab, name: tab });
  if (!tabs) return { ok: false, result: "notOpen" };
  return { ok: false, result: "notFound", tabs: tabs.map(namedTab) };
}

export function startRevealRequests(): () => void {
  return EventsOn("reveal-tab-request", (asked: RevealTabRequest & { request: number }) => {
    answerReveal(asked)
      .then((answer) => AnswerTabRequest(asked.request, answer))
      .catch(() => {});
  });
}
