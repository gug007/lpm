import { dayName } from "../../autoCleanup";
import { formatDisk } from "../../formatDisk";
import { useSecondsClock } from "../../hooks/useSecondsClock";
import type { ProjectInfo } from "../../types";
import { formatElapsed } from "../backgroundRunToastText";
import { ProjectBar } from "../ProjectBar";
import { SpinnerIcon } from "./icons";

function whyText(cleaned: NonNullable<ProjectInfo["installing"]>["cleaned"], now: number): string {
  if (!cleaned) return "They were cleaned to free space.";
  const day = dayName(cleaned.at, now);
  const when = day === "today" || day === "yesterday" ? day : `on ${day}`;
  return `They were cleaned ${when} to free ${formatDisk(cleaned.freed)}.`;
}

/** Above a project whose Start first brings back the packages lpm cleaned. */
export function StartInstallsBar({
  installing: { command, startedAt, cleaned },
  visible,
}: {
  installing: NonNullable<ProjectInfo["installing"]>;
  visible: boolean;
}) {
  const now = useSecondsClock(!visible);
  return (
    <ProjectBar>
      <span role="status" aria-label="Installing the packages first" className="flex shrink-0 text-[var(--accent-cyan)]">
        <SpinnerIcon />
      </span>
      <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
        <span className="font-medium text-[var(--text-primary)]">Installing the packages first.</span> {whyText(cleaned, now)}
      </span>
      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
        {command} · {formatElapsed(now - startedAt)}
      </span>
    </ProjectBar>
  );
}
