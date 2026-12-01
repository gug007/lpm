// An "@" pick of another agent tab: the composer shows the tab's name as a chip,
// and the agent gets that name with the tab's id and how to act on it, since it
// can't see lpm's tabs on its own. `lpm when-done` queues a prompt for the
// agent's own tab that lpm sends once the named one finishes its turn, so a
// prompt like "review it when @builder finishes" needs no polling.

import { agentLabel } from "./aiLimit";
import type { MentionItem } from "./mentions";
import { parsePeerMarker } from "./peer/markers";
import type { AICLI } from "./types";

export interface AgentTab {
  id: string;
  label: string;
  cli?: string;
}

export interface AgentRef {
  name: string;
  agent: string;
  tab: string;
}

const MARK = " agent in lpm tab ";
const NAME_MAX = 200;
const AGENT_MAX = 40;

// A name sits between quotes, so a quote of its own can't end it early.
const quotable = (name: string) => name.replace(/"/g, "'").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

const tail = (tab: string) =>
  `${MARK}${tab}: lpm status shows what it's doing, and lpm when-done ${tab} "<prompt>" sends you <prompt> once it finishes its turn)`;

export function agentMentionText(ref: AgentRef): string {
  return `"${quotable(ref.name)}" (${ref.agent}${tail(ref.tab)}`;
}

// The id the agent's lpm knows the tab by: a paired computer's tab carries
// this one's marker in front of it.
export function hostTabId(id: string): string {
  const peer = parsePeerMarker(id);
  return peer?.kind === "name" ? peer.raw : id;
}

// The project's other agent tabs, for the "@" menu's Agents group.
export function agentMentionItems(terminals: AgentTab[], ownTerminalId: string): MentionItem[] {
  return terminals
    .filter((t) => t.cli && t.id !== ownTerminalId)
    .map((t) => {
      const agent = agentLabel(t.cli as AICLI);
      const name = quotable(t.label) || agent;
      return {
        kind: "agent",
        label: name,
        insert: agentMentionText({ name, agent, tab: hostTabId(t.id) }),
        search: name,
        detail: agent,
        terminalId: t.id,
      };
    });
}

export interface AgentMatch extends AgentRef {
  start: number;
  end: number;
}

// Every agent reference written out in `value`, found from its fixed middle
// outwards: a pattern for the whole of it backtracks over a long line.
export function findAgentMentions(value: string): AgentMatch[] {
  const out: AgentMatch[] = [];
  let floor = 0;
  for (let at = value.indexOf(MARK); at !== -1; at = value.indexOf(MARK, at + 1)) {
    const head = /"([^"\n]+)" \(([^()"\n]+)$/.exec(value.slice(Math.max(floor, at - NAME_MAX - AGENT_MAX - 4), at));
    const tab = /^[^\s:"]+/.exec(value.slice(at + MARK.length, at + MARK.length + 200))?.[0];
    if (!head || !tab || !value.startsWith(tail(tab), at)) continue;
    const start = at - head[0].length;
    const end = at + tail(tab).length;
    out.push({ start, end, name: head[1], agent: head[2], tab });
    floor = end;
    at = end - 1;
  }
  return out;
}
