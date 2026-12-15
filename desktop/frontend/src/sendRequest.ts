// `lpm send <tab> "text"`: the agent tab a prompt goes to, found by its id or by
// its name in the project asked about, as `lpm close` and `lpm focus` find one
// (tabsend.rs queues it, the CLI's send.rs).

import { AnswerTabRequest } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { matchingTabs, namedTab } from "./tabClose/decide";
import type { NamedTab } from "./tabClose/request";
import { tabNamesOf } from "./tabNames";

export interface SendTabRequest {
  project: string;
  /** A tab's id or its name. */
  tab: string;
}

export type SendTabAnswer =
  | ({ ok: true; result: "found"; key: string; agent: string } & NamedTab)
  | ({ ok: false; result: "notAgent" } & NamedTab)
  | { ok: false; result: "notFound" | "ambiguous"; tabs: NamedTab[] }
  | { ok: false; result: "notOpen" };

export async function answerSend({ project, tab }: SendTabRequest): Promise<SendTabAnswer> {
  const tabs = await tabNamesOf(project);
  if (!tabs) return { ok: false, result: "notOpen" };
  const found = matchingTabs(tabs, tab);
  if (found.length > 1) return { ok: false, result: "ambiguous", tabs: found.map(namedTab) };
  if (found.length === 0) return { ok: false, result: "notFound", tabs: tabs.map(namedTab) };
  const [one] = found;
  if (!one.agent) return { ok: false, result: "notAgent", ...namedTab(one) };
  return { ok: true, result: "found", ...namedTab(one), key: one.key ?? one.id, agent: one.agent };
}

export function startSendRequests(): () => void {
  return EventsOn("send-tab-request", (asked: SendTabRequest & { request: number }) => {
    answerSend(asked)
      .then((answer) => AnswerTabRequest(asked.request, answer))
      .catch(() => {});
  });
}
