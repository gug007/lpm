import { count } from "../count";
import { capitalized } from "../generate";
import type { WorkingActivity } from "./activity";
import { startsTurn } from "./teammates";
import type { ConversationItem, ToolItem } from "./types";

// What a call sent to the background says until it's back (agent_conversation_background.rs).
const AWAY = "in the background";
/** The most agent lines the list shows before the ones back fold into "+N back". */
const TRAY_LINES = 5;

export interface TrayAgent {
  /** The call that sent it off. */
  id: string;
  /** What it was asked. */
  name: string;
  item: ToolItem;
  state: "working" | "back" | "failed" | "stopped";
}

/** The kind of a workflow Claude ran: one line for all of its agents, each
 *  with a chat of its own, and none of its own. */
export const WORKFLOW = "workflow";

const isAgent = (item: ConversationItem): item is ToolItem => item.kind === "tool" && item.agent !== undefined;

/** An agent whose own chat can open in place of main's. */
export const hasChat = (item: ToolItem): boolean => item.agent?.kind !== WORKFLOW;

/** Still out: at work, or sent to the background and not back. A call left
 *  running by an agent that's no longer live isn't. */
export function isOut(item: ToolItem, live: boolean): boolean {
  if (!item.agent || item.agent.ended) return false;
  return item.note === AWAY || (item.state === "running" && live);
}

/** Cut off before it was done: left running by an agent that's no longer live,
 *  or gone quiet in the background. */
export function isCutOff(item: ToolItem, live: boolean): boolean {
  if (item.state === "running") return !live;
  return item.note === AWAY && item.agent?.quiet === true;
}

/** The agent that sent it off has its report. */
export const hasReported = (item: ToolItem): boolean => item.state === "done" && item.note !== AWAY;

/** The agents to list while any is out: every one sent off from the turn the
 *  earliest still out was sent in. Empty once all are back. */
export function trayAgents(items: ConversationItem[], live: boolean): TrayAgent[] {
  const first = items.findIndex((item) => isAgent(item) && isOut(item, live));
  if (first === -1) return [];
  let start = first;
  while (start > 0 && !startsTurn(items[start])) start--;
  return items.slice(start).filter(isAgent).map((item) => trayAgent(item, live));
}

// The same line for an entry a poll left alone, so the rows drawn from it don't
// draw again.
const made = new WeakMap<ToolItem, TrayAgent>();

function trayState(item: ToolItem, live: boolean): TrayAgent["state"] {
  if (isOut(item, live)) return "working";
  if (item.state === "failed") return "failed";
  return isCutOff(item, live) ? "stopped" : "back";
}

function trayAgent(item: ToolItem, live: boolean): TrayAgent {
  const state = trayState(item, live);
  const known = made.get(item);
  if (known?.state === state) return known;
  const agent: TrayAgent = { id: item.id, name: item.subject || item.verb, item, state };
  made.set(item, agent);
  return agent;
}

/** The agent `id` among `items`, out or not. */
export function findAgent(items: ConversationItem[], id: string, live: boolean): TrayAgent | null {
  const item = items.find((entry) => entry.id === id);
  return item && isAgent(item) ? trayAgent(item, live) : null;
}

/** The lines shown: all of them, or past `TRAY_LINES`, the ones at work and
 *  the one open first, then the ones back as room allows, in launch order. */
export function shownAgents(agents: TrayAgent[], open: string | null, all: boolean): TrayAgent[] {
  if (all || agents.length <= TRAY_LINES) return agents;
  const kept = new Set(agents.filter((a) => a.state === "working" || a.id === open).map((a) => a.id));
  for (const agent of agents) {
    if (kept.size >= TRAY_LINES) break;
    kept.add(agent.id);
  }
  return agents.filter((a) => kept.has(a.id));
}

/** When the first of them was sent: the list's time counts from it. */
export function traySince(agents: TrayAgent[]): number | undefined {
  return agents.find((a) => a.item.at !== undefined)?.item.at;
}

const TALLY: TrayAgent["state"][] = ["working", "back", "failed", "stopped"];

/** "3 working, 1 back, 1 failed". */
export function trayTally(agents: TrayAgent[]): string {
  return TALLY.map((state) => [state, agents.filter((a) => a.state === state).length] as const)
    .filter(([, n]) => n > 0)
    .map(([state, n]) => `${n} ${state}`)
    .join(", ");
}

/** The kind most of the agents share, which their lines leave out: only one
 *  that differs says its kind. */
export function trayKind(agents: TrayAgent[]): string | undefined {
  const counts = new Map<string, number>();
  let most: string | undefined;
  for (const { item } of agents) {
    const kind = item.agent?.kind;
    if (!kind) continue;
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    if (most === undefined || n > (counts.get(most) ?? 0)) most = kind;
  }
  return most;
}

export interface MainAt {
  /** Claude is at work itself, and on what when a step says. */
  busy: boolean;
  activity: WorkingActivity | null;
  /** It waits for an answer, to its own question or an agent's. */
  asking: boolean;
}

/** What main, Claude itself, is at while its agents are out: its own step, else
 *  "Waiting on 3 agents". */
export function trayMainStep(agents: TrayAgent[], { busy, activity, asking }: MainAt): string {
  if (asking) return "Waiting for your answer";
  if (busy) return activity ? [activity.verb, activity.subject].filter(Boolean).join(" ") : "Working";
  const working = agents.filter((agent) => agent.state === "working").length;
  return working > 0 ? `Waiting on ${count(working, "agent", "agents")}` : "All agents are back";
}

/** A subagent's kind, time and steps, as its card and its chat's bar say them:
 *  "Explore agent · 42s · 12 steps", "Workflow · 3m 10s". */
export function agentMeta(item: ToolItem, time: string | undefined): string {
  const { kind, steps } = item.agent ?? {};
  const what = kind === WORKFLOW ? "Workflow" : kind ? `${capitalized(kind)} agent` : "Agent";
  return [what, time, steps !== undefined && count(steps, "step", "steps")]
    .filter(Boolean)
    .join(" · ");
}

const FORWARDED = /^Pass this message on to the ".*" agent with SendMessage, word for word:\n\n/;

/** A message for an agent at work, as Claude gets it to pass on: Claude Code
 *  has no way in for one typed at the prompt unless the agent was named. One
 *  passed on before, back to be sent again, is asked for once. */
export function forwardedTo(name: string, text: string): string {
  return `Pass this message on to the "${name}" agent with SendMessage, word for word:\n\n${typedMessage(text)}`;
}

/** The message as it was written, without what asks Claude to pass it on. */
export const typedMessage = (text: string): string => text.replace(FORWARDED, "");
