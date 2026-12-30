import { LIMIT_TONE } from "./agentLimit";
import { PAUSED_TONE, pauseOf } from "./agentPause";
import {
  STATUS_DONE,
  STATUS_ERROR,
  STATUS_RUNNING,
  STATUS_WAITING,
  type StatusEntry,
} from "./types";

/** What an agent is doing, in product words. `idle` is the catch-all for a
 *  status nothing acts on. */
export type AgentState = "needs-you" | "error" | "working" | "done" | "idle";

export const AGENT_STATE_LABEL: Record<AgentState, string> = {
  "needs-you": "Needs you",
  error: "Problem",
  working: "Working",
  done: "Done",
  idle: "Idle",
};

/** How a state reads: the color it takes, and for the two the app animates, the
 *  motion — a shimmer while working, an amber pulse while it needs you. */
export const AGENT_STATE_TONE: Record<AgentState, string> = {
  "needs-you": "sidebar-waiting",
  error: "text-[var(--accent-red)]",
  working: "sidebar-shimmer",
  done: "text-[var(--accent-blue)]",
  idle: "text-[var(--text-muted)]",
};

/** Attention order; lower is more urgent. */
export const AGENT_STATE_RANK: Record<AgentState, number> = {
  "needs-you": 0,
  error: 1,
  working: 2,
  done: 3,
  idle: 4,
};

export function agentStateOf(value: string): AgentState {
  if (value === STATUS_WAITING) return "needs-you";
  if (value === STATUS_ERROR) return "error";
  if (value === STATUS_RUNNING) return "working";
  if (value === STATUS_DONE) return "done";
  return "idle";
}

/** How many of `states` are mid-task (working, or stopped on a question), and
 *  how many of those ask. */
export function countBusy(states: readonly AgentState[]): { count: number; asking: number } {
  const asking = states.filter((state) => state === "needs-you").length;
  return { count: asking + states.filter((state) => state === "working").length, asking };
}

/** Whether the agent in the tab `paneID` is mid-task, stopped on a question included. */
export function paneIsBusy(entries: readonly StatusEntry[], paneID: string): boolean {
  return countBusy(entries.filter((e) => e.paneID === paneID).map((e) => agentStateOf(e.value))).count > 0;
}

export interface ProjectStatus {
  isDone: boolean;
  isWaiting: boolean;
  isError: boolean;
  /** An agent ran out of its plan. */
  isAtLimit: boolean;
  className: string | null;
}

const ERROR_NAME_CLASS = "text-[var(--accent-red-text)]";

// A project holds one status per agent; the row decoration shows the most
// urgent of them. `limited` says which tabs stopped at their plan's limit.
export function computeProjectStatus(
  entries: StatusEntry[] | undefined,
  limited?: (terminalId: string) => boolean,
): ProjectStatus {
  let isWorking = false;
  let isPaused = false;
  let isDone = false;
  let isWaiting = false;
  let isError = false;
  let isAtLimit = false;
  for (const entry of entries ?? []) {
    switch (agentStateOf(entry.value)) {
      case "working":
        if (pauseOf(entry)) isPaused = true;
        else isWorking = true;
        break;
      case "done":
        isDone = true;
        break;
      case "needs-you":
        isWaiting = true;
        break;
      case "error":
        if (entry.paneID && limited?.(entry.paneID)) isAtLimit = true;
        else isError = true;
        break;
    }
  }
  const className = isWaiting
    ? "sidebar-waiting"
    : isError
    ? ERROR_NAME_CLASS
    : isAtLimit
    ? LIMIT_TONE
    : isWorking
    ? "sidebar-shimmer"
    : isPaused
    ? PAUSED_TONE
    : isDone
    ? AGENT_STATE_TONE.done
    : null;
  return { isDone, isWaiting, isError, isAtLimit, className };
}

// The rows listed under an expanded project already pulse while they wait,
// shimmer while they work and turn blue when done, so the name only carries
// those states while the rows are folded away. A problem or a
// used-up plan stays on the name either way. A muted name (a config error, a merged copy) stays grey for a
// finished agent; the live states still show through it.
export function rowNameClass(status: ProjectStatus, tasksListed: boolean, muted = false): string | null {
  if (tasksListed) return status.isError ? ERROR_NAME_CLASS : status.isAtLimit ? LIMIT_TONE : null;
  if (muted && status.className === AGENT_STATE_TONE.done) return null;
  return status.className;
}

// The agents whose hooks report status. Status entries carry no provider
// field; each agent's hooks encode it in the key prefix
// (src-tauri/src/agentkind.rs).
const STATUS_AGENTS = [
  { provider: "claude", keyPrefix: "claude_code_", label: "Claude Code", short: "Claude", color: "#D97757" },
  { provider: "codex", keyPrefix: "codex_", label: "Codex", short: "Codex", color: "#10A37F" },
  { provider: "gemini", keyPrefix: "gemini_", label: "Gemini CLI", short: "Gemini", color: "#4796E3" },
  { provider: "cursor", keyPrefix: "cursor_", label: "Cursor", short: "Cursor", color: "var(--text-primary)" },
  { provider: "opencode", keyPrefix: "opencode_", label: "OpenCode", short: "OpenCode", color: "#FAB283" },
  { provider: "omp", keyPrefix: "omp_", label: "omp", short: "omp", color: "#F97316" },
] as const;

export type StatusProvider = (typeof STATUS_AGENTS)[number]["provider"] | "unknown";

export interface ProviderMeta {
  label: string;
  short: string;
  color: string;
}

const PROVIDER_META: Record<string, ProviderMeta> = {
  ...Object.fromEntries(STATUS_AGENTS.map(({ provider, label, short, color }) => [provider, { label, short, color }])),
  unknown: { label: "Agent", short: "Agent", color: "var(--text-muted)" },
};

export function providerMeta(key: string): ProviderMeta {
  return PROVIDER_META[key] ?? { label: key, short: key, color: "var(--text-muted)" };
}

/** The status key prefix an agent's hooks report under. */
export function statusKeyPrefix(provider: StatusProvider): string | undefined {
  return STATUS_AGENTS.find((agent) => agent.provider === provider)?.keyPrefix;
}

export function statusProvider(key: string): StatusProvider {
  return STATUS_AGENTS.find(({ keyPrefix }) => key.startsWith(keyPrefix))?.provider ?? "unknown";
}
