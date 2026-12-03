import { failures } from "./failures";
import type { ConversationItem, ToolItem } from "./types";

/** What a finished turn's work came to, by kind of step. */
export interface WorkTally {
  steps: number;
  agents: number;
  /** Reads, and searches, as calls. */
  read: number;
  searched: number;
  /** Files edited. */
  edited: number;
  /** Commands run. */
  ran: number;
  /** Calls of any other kind: a web fetch, an MCP tool. */
  other: number;
  /** Calls still failed when the turn ended, shown without opening it. */
  failed: ToolItem[];
  /** Failed calls a later run of the same step put right. */
  fixed: number;
}

export function tally(work: ConversationItem[]): WorkTally {
  const calls = work.filter(
    (item): item is ToolItem => item.kind === "tool" && !item.todos && item.what !== "think",
  );
  const edited = new Set(
    calls.filter((call) => call.what === "edit" && call.state === "done" && call.path).map((call) => call.path),
  );
  const agents = calls.filter((call) => call.agent).length;
  const of = (what: ToolItem["what"]) => calls.filter((call) => call.what === what && !call.agent).length;
  return {
    steps: calls.length,
    agents,
    read: of("read"),
    searched: of("search"),
    edited: edited.size,
    ran: of("run"),
    other: of("other"),
    ...failures(calls),
  };
}

export type WorkPartKind = "agents" | "read" | "searched" | "edited" | "ran" | "other";

export interface WorkPart {
  kind: WorkPartKind;
  text: string;
}

const WORDS: Record<WorkPartKind, (n: number) => string> = {
  agents: (n) => (n === 1 ? "1 agent" : `${n} agents`),
  read: (n) => `read ${n}`,
  searched: (n) => `searched ${n}`,
  edited: (n) => `edited ${n}`,
  ran: (n) => `ran ${n}`,
  other: (n) => `${n} more`,
};

const ORDER: WorkPartKind[] = ["agents", "read", "searched", "edited", "ran", "other"];

// What the work did, a part a kind, in the order a turn usually goes:
// "1 agent", "read 3", "searched 1", "edited 5", "ran 2", "2 more".
export function workParts(work: WorkTally): WorkPart[] {
  return ORDER.filter((kind) => work[kind] > 0).map((kind) => ({ kind, text: WORDS[kind](work[kind]) }));
}
