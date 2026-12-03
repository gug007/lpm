import { Check, LoaderCircle, Minus, X } from "lucide-react";
import type { ToolState } from "../../conversation/types";

const MARKS = {
  running: {
    Icon: LoaderCircle,
    label: "Running",
    tone: "text-[var(--accent-blue)] motion-safe:animate-spin",
  },
  done: { Icon: Check, label: "Done", tone: "text-[var(--accent-green)]" },
  failed: { Icon: X, label: "Failed", tone: "text-[var(--accent-red)]" },
  stopped: { Icon: Minus, label: "Stopped", tone: "text-[var(--text-muted)]" },
} as const;

export type MarkTone = keyof typeof MARKS;

// A call that was running when its agent stopped will never finish.
export function markTone(state: ToolState, live: boolean): MarkTone {
  if (state === "failed") return "failed";
  if (state === "running") return live ? "running" : "stopped";
  return "done";
}

// How a step went, told by its shape as well as its colour.
export function ConversationMark({ tone }: { tone: MarkTone }) {
  const { Icon, label, tone: color } = MARKS[tone];
  return <Icon size={12} strokeWidth={2.75} role="img" aria-label={label} className={`shrink-0 ${color}`} />;
}
