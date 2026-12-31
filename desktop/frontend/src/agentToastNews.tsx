import { limitIsOver } from "./agentLimit";
import type { AgentState } from "./agentStatus";
import { formatDuration } from "./jobsFormat";
import { ToastAsk } from "./notifications/ToastAsk";
import { ToastReason } from "./notifications/ToastReason";
import type { NotificationEvent, ToastOptions } from "./notifications/types";
import { whenWords } from "./sendLater/limitContinue";
import type { SidebarAgentRow } from "./sidebarAgents";
import type { AgentProblem } from "./store/agentProblems";
import type { StatusEntry } from "./types";

export type Notable = Extract<AgentState, "needs-you" | "done" | "error">;

const NOTABLE: Record<Notable, { event: NotificationEvent; kind: "warning" | "success" | "error"; verb: string }> = {
  "needs-you": { event: "agentWaiting", kind: "warning", verb: "needs you" },
  done: { event: "agentDone", kind: "success", verb: "finished" },
  error: { event: "agentError", kind: "error", verb: "hit a problem" },
};

export const isNotable = (state: AgentState): state is Notable => state in NOTABLE;

export interface AgentNews {
  row: Pick<SidebarAgentRow, "title" | "provider"> & { state: Notable };
  /** The project as people read it. */
  where: string;
  /** The connected computer it's on, when it isn't this one. */
  computer?: string | null;
  /** Millis the turn ran before it stopped, when that is known. */
  ran?: number;
  /** What the agent asks, once it could be read. */
  question?: string;
  /** Why it stopped, as far as that is known. */
  problem?: AgentProblem;
}

/** How long a turn ran before the state it is in now; undefined when nobody saw
 *  it start. */
export function turnRan(entry: StatusEntry | undefined): number | undefined {
  if (!entry?.turnStart || entry.timestamp <= entry.turnStart) return undefined;
  return entry.timestamp - entry.turnStart;
}

/** Why an agent stopped, in a sentence or in its own words. */
export function reasonText(problem: AgentProblem | undefined, now: number): string | undefined {
  const limit = problem?.limit;
  if (!limit) return problem?.text ?? undefined;
  if (limitIsOver(limit, now)) return `${limit.headline}. It has reset, so the agent can go on.`;
  return limit.resetsAt ? `${limit.headline}. It resets ${whenWords(limit.resetsAt, now)}.` : `${limit.headline}.`;
}

/** On one line, where a long project name gives way before the computer's. */
const onComputer = (where: string, rest: string) => (
  <span className="flex min-w-0">
    <span className="min-w-[4ch] shrink-[1000] truncate" title={where}>
      {where}
    </span>
    <span className="min-w-0 truncate whitespace-pre">{rest}</span>
  </span>
);

/** What the alert for an agent's news says. */
export function agentToastOf(
  { row, where, computer, ran, question, problem }: AgentNews,
  now: number,
): { kind: "warning" | "success" | "error"; title: string; options: ToastOptions } {
  const { event, kind, verb } = NOTABLE[row.state];
  const failed = row.state === "error";
  const reason = failed ? reasonText(problem, now) : undefined;
  const took = failed && ran !== undefined && ran >= 1000 ? `after ${formatDuration(Math.floor(ran / 1000))}` : null;
  // A tab with no name of its own goes by its agent's, which the title has said.
  const agent = row.title === row.provider ? null : row.provider;
  const more = [agent, took].filter(Boolean).map((part) => ` · ${part}`).join("");
  return {
    kind,
    title: `${row.title} ${failed && problem?.limit ? "stopped at a usage limit" : verb}`,
    options: {
      event,
      description: computer ? onComputer(where, ` on ${computer}${more}`) : `${where}${more}`,
      content: question ? <ToastAsk text={question} /> : reason ? <ToastReason text={reason} /> : undefined,
      ...(failed && { copy: reason ?? null }),
    },
  };
}
