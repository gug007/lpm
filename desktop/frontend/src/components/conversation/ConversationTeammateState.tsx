import { Check, X } from "lucide-react";
import type { TeammateState } from "../../conversation/types";

const TAGS = {
  finished: {
    label: "Finished",
    Icon: Check,
    tone: "bg-[color-mix(in_srgb,var(--accent-green)_12%,transparent)] text-[var(--accent-green-text)]",
  },
  failed: {
    label: "Stopped",
    Icon: X,
    tone: "bg-[color-mix(in_srgb,var(--accent-red)_12%,transparent)] text-[var(--accent-red-text)]",
  },
  idle: {
    label: "Idle",
    Icon: null,
    tone: "bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] text-[var(--text-muted)]",
  },
} as const;

// How a teammate's turn went, by its shape as well as its colour. A plain
// message has no tag.
export function ConversationTeammateState({ state }: { state: TeammateState }) {
  const tag = state === "message" ? undefined : TAGS[state];
  if (!tag) return null;
  const { label, Icon, tone } = tag;
  return (
    <span className={`flex shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-medium ${tone}`}>
      {Icon && <Icon size={11} strokeWidth={3} aria-hidden="true" />}
      {label}
    </span>
  );
}
