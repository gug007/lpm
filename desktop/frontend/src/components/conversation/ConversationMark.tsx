import { Check, LoaderCircle, Minus, RotateCcw, X } from "lucide-react";
import { isCutOff, isOut } from "../../conversation/agentsTray";
import type { ToolItem, ToolState } from "../../conversation/types";
import { ASK_DOT } from "./conversationScope";
import { LINE_TONES, useStepLine } from "./stepLine";

const MARKS = {
  running: {
    Icon: LoaderCircle,
    label: "Running",
    tone: "text-[var(--accent-blue)] motion-safe:animate-spin",
  },
  done: { Icon: Check, label: "Done", tone: "text-[var(--accent-green)]" },
  failed: { Icon: X, label: "Failed", tone: "text-[var(--accent-red)]" },
  retried: { Icon: RotateCcw, label: "Retried", tone: "text-[var(--text-muted)]" },
  stopped: { Icon: Minus, label: "Stopped", tone: "text-[var(--text-muted)]" },
} as const;

// Waiting is a call that asks to be let run.
export type MarkTone = keyof typeof MARKS | "waiting";

// A call that was running when its agent stopped will never finish; a failed
// one a later run of the same step put right was retried.
export function markTone(state: ToolState, live: boolean, retried?: boolean): MarkTone {
  if (state === "failed") return retried ? "retried" : "failed";
  if (state === "running") return live ? "running" : "stopped";
  return "done";
}

// A subagent still out, at work or sent to the background and not back yet,
// runs though the call that sent it off is over.
export function agentTone(item: ToolItem, live: boolean): MarkTone {
  if (item.state === "failed") return "failed";
  if (isOut(item, live)) return "running";
  return isCutOff(item, live) ? "stopped" : markTone(item.state, live);
}

// A run of steps failed only when none of them worked: one failure among steps
// that did is told by the run's red count, not by its mark. A run that ended on
// a failure it got past reads as done.
export function groupTone(failed: number, steps: number, last: ToolItem, live: boolean): MarkTone {
  if (failed > 0 && failed === steps) return "failed";
  return last.state === "failed" ? "done" : markTone(last.state, live);
}

// How a step went, told by its shape as well as its colour. On a plain line, or
// `quiet`, only what's running or failed has a colour.
export function ConversationMark({ tone, quiet }: { tone: MarkTone; quiet?: boolean }) {
  const line = useStepLine();
  if (tone === "waiting") {
    return (
      <span role="img" aria-label="Waiting for approval" className="flex w-3 shrink-0 justify-center">
        <span className={ASK_DOT} />
      </span>
    );
  }
  const { Icon, label, tone: own } = MARKS[tone];
  const settled = tone !== "running" && tone !== "failed";
  const color = settled && line ? LINE_TONES.note : settled && quiet ? "text-[var(--text-muted)]" : own;
  return <Icon size={12} strokeWidth={2.75} role="img" aria-label={label} className={`shrink-0 ${color}`} />;
}
