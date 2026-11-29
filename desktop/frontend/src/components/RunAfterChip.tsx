import { useRunAfterWait } from "../store/runAfter";
import { ClockIcon } from "./icons";

// What a button wears while it waits to run: "after CI".
export function RunAfterChip({ project, action }: { project: string; action: string }) {
  const wait = useRunAfterWait(project, action);
  if (!wait) return null;
  return (
    <span
      title={`Runs after ${wait.label}${wait.now ? ` · ${wait.now}` : ""}`}
      className="ml-1 flex shrink-0 items-center gap-1 rounded bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] px-1.5 py-px text-[10px] font-medium text-[var(--accent-amber)]"
    >
      <ClockIcon size={10} />
      {wait.chip}
    </span>
  );
}
