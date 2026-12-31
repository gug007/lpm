import type { AgentState } from "../agentStatus";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { isShellAtPrompt } from "../shellCommand";
import type { AfterTab, SendLaterHold } from "../store/sendLater";

// How long a terminal that just took a prompt is left alone: its agent reports
// that it started only once its own hook runs, and until then it looks ready.
export const SENT_SETTLE_MS = 20_000;
// An agent interrupted mid-turn keeps reporting it is working. After this long
// with no output at all it is taken to be idle.
export const STALE_WORKING_MS = 2 * 60_000;
// An agent still drawing its screen after starting isn't reading input yet;
// once it has been quiet this long, it is.
export const SETTLED_QUIET_MS = 1_500;
const SWITCH_RETRY_MS = 2_000;
const PANEL_RETRY_MS = 2_000;
const STARTING_RETRY_MS = 5_000;
const OCCUPIED_RETRY_MS = 10_000;

// What holds the terminal's tty: its shell at the prompt, some other program
// (the agent, a server…), or unknown (a remote pane, an older Mac).
export type Foreground = "shell" | "program" | "unknown";

export interface ReadinessInput {
  now: number;
  force: boolean;
  // Written for an agent: one must be running there. Otherwise it's a shell
  // command, and the shell must be at its prompt.
  forAgent: boolean;
  foreground: Foreground;
  agent: AgentState | undefined;
  quietMs: number;
  switchingModel: boolean;
  // A panel a command opened covers the agent's input.
  panelOpen: boolean;
  lastSentAt: number | null;
  // Queued for when the agent is done, and the turn it waited for ended in a
  // problem: "now commit it" mustn't follow a failure.
  stoppedOnProblem: boolean;
  // Queued, and you stopped the agent since: it waits for Resume.
  paused: boolean;
}

export type Readiness =
  | { ready: true }
  | { ready: false; hold: SendLaterHold; retryAt: number | null };

const hold = (h: SendLaterHold, retryAt: number | null): Readiness => ({ ready: false, hold: h, retryAt });

// Whether a due prompt can go into its terminal now. It never goes into a shell
// that is waiting for its agent to start — the shell would run it — nor into a
// question the agent is asking, which it would answer, nor into a panel it has
// open, which would take it as keys. It waits while the agent works; Send now
// skips that wait, as pressing ↵ would.
export function readiness(input: ReadinessInput): Readiness {
  const verdict = agentReadiness(input);
  return verdict.ready && input.panelOpen ? hold("panel", input.now + PANEL_RETRY_MS) : verdict;
}

function agentReadiness(input: ReadinessInput): Readiness {
  const { now } = input;
  if (input.switchingModel) return hold("busy", now + SWITCH_RETRY_MS);
  if (input.forAgent && input.foreground === "shell") return hold("starting", now + STARTING_RETRY_MS);
  if (input.agent === "needs-you") return hold("asking", null);
  if (input.forAgent && input.agent !== "working" && input.quietMs < SETTLED_QUIET_MS) {
    return hold("settling", now + (SETTLED_QUIET_MS - input.quietMs));
  }
  if (input.force) return { ready: true };
  if (input.paused) return hold("stopped", null);
  if (input.stoppedOnProblem) return hold("problem", null);
  if (!input.forAgent && input.foreground === "program") return hold("busy", now + OCCUPIED_RETRY_MS);
  if (input.lastSentAt !== null && now - input.lastSentAt < SENT_SETTLE_MS) {
    return hold("busy", input.lastSentAt + SENT_SETTLE_MS);
  }
  if (input.agent === "working") {
    if (input.quietMs >= STALE_WORKING_MS) return { ready: true };
    return hold("busy", now + (STALE_WORKING_MS - input.quietMs));
  }
  return { ready: true };
}

// A tab `lpm when-done` was pointed at gets this long to start the turn the
// prompt waits for; one that hasn't by then isn't going to.
export const AFTER_START_MS = 60_000;

export interface AfterInput {
  now: number;
  createdAt: number;
  // The tab is open in this window.
  open: boolean;
  agent: PaneAgentStatus | null;
  // Its agent was seen working or asking since the prompt was queued.
  sawBusy: boolean;
  // The turn it waited for ended in a problem.
  stoppedOnProblem: boolean;
}

export type AfterReadiness = { ready: true } | { ready: false; hold: SendLaterHold; retryAt: number | null };

// Whether the other tab a prompt waits on is through with its turn. A question
// it asks isn't the end of its turn, and a turn that ended on a problem holds
// the prompt, as a problem in its own tab does.
export function afterReadiness(input: AfterInput): AfterReadiness {
  if (!input.open) return { ready: false, hold: "gone", retryAt: null };
  const state = input.agent?.state;
  if (state === "working" || state === "needs-you") return { ready: false, hold: "after", retryAt: null };
  if (input.stoppedOnProblem) return { ready: false, hold: "problem", retryAt: null };
  const ended = input.agent?.until ?? input.agent?.since ?? 0;
  if (input.sawBusy || ended > input.createdAt) return { ready: true };
  const startBy = input.createdAt + AFTER_START_MS;
  return input.now >= startBy ? { ready: true } : { ready: false, hold: "after", retryAt: startBy };
}

export interface AfterWait {
  tab: AfterTab;
  readiness: AfterReadiness;
}

export type AfterAllReadiness =
  | { ready: true }
  | { ready: false; hold: SendLaterHold; left: AfterTab[]; retryAt: number | null };

// The same for every tab a prompt waits on. One that was closed or hit a problem
// holds it only once no other is still at its turn.
export function afterAllReadiness(waits: AfterWait[]): AfterAllReadiness {
  const left = waits.flatMap(({ tab, readiness: r }) => (r.ready ? [] : [{ tab, ...r }]));
  const first = left.find((w) => w.hold === "after") ?? left[0];
  if (!first) return { ready: true };
  const times = left.flatMap((w) => (w.retryAt === null ? [] : [w.retryAt]));
  return {
    ready: false,
    hold: first.hold,
    left: [first.tab, ...left.filter((w) => w !== first).map((w) => w.tab)],
    retryAt: times.length ? Math.min(...times) : null,
  };
}

export function foregroundKind(command: string | null | undefined): Foreground {
  if (!command?.trim()) return "unknown";
  return isShellAtPrompt(command) ? "shell" : "program";
}
