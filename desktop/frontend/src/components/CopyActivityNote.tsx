import { Bot, Play } from "lucide-react";
import { activityText } from "../copyActivity";
import { useCopyActivity } from "../hooks/useCopyActivity";
import type { ProjectInfo } from "../types";

// The agents and services that deleting this copy would stop.
export function CopyActivityNote({ copy }: { copy: ProjectInfo }) {
  const activity = useCopyActivity(copy);
  if (!activity) return null;
  const Icon = activity.agents.length > 0 ? Bot : Play;
  return (
    <p
      role="status"
      className="mt-3 flex gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_12%,var(--bg-primary))] px-3 py-2 text-[12px] leading-snug text-[var(--accent-amber-text)]"
    >
      <Icon size={13} aria-hidden="true" className="mt-px shrink-0" />
      <span className="min-w-0 break-words">{activityText(activity)}</span>
    </p>
  );
}
