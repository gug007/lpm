import type { ToolState } from "../../conversation/types";

const TONES = {
  running: "bg-[var(--accent-blue)] animate-pulse",
  done: "bg-[var(--accent-green)]",
  failed: "bg-[var(--accent-red)]",
  stale: "bg-[var(--text-muted)]",
} as const;

export type DotTone = keyof typeof TONES;

// A call that was running when its agent stopped will never finish: grey, not blue.
export function dotTone(state: ToolState, live: boolean): DotTone {
  if (state === "failed") return "failed";
  if (state === "running") return live ? "running" : "stale";
  return "done";
}

export function ConversationDot({ tone }: { tone: DotTone }) {
  return <span aria-hidden="true" className={`h-[7px] w-[7px] shrink-0 rounded-full ${TONES[tone]}`} />;
}
