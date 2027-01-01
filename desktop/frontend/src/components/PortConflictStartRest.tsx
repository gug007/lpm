import { listPhrase } from "../cronDescribe";
import { peerRawName } from "../peer/markers";
import { holderProject } from "../portConflictHolder";
import { startsWithout, startWithout } from "../startWithout";
import { useAppStore, type PortConflictPrompt } from "../store/app";
import { displayNameForProjectName } from "./ProjectNameDisplay";

// In the port conflict dialog: starts every other service and leaves what
// holds the taken ports alone. Nothing when no other service is left to start.
export function PortConflictStartRest({ prompt }: { prompt: PortConflictPrompt }) {
  const projects = useAppStore((s) => s.projects);
  const busy = useAppStore((s) => s.resolvingPortConflict);
  const project = projects.find((p) => p.name === prompt.projectName);
  const rest = prompt.rest;
  if (!project || !rest) return null;
  const leftOut = [...new Set(prompt.conflicts.map((c) => c.service))];
  const starts = startsWithout(project, rest, leftOut);
  if (starts.length === 0) return null;

  const holders = [
    ...new Set(
      prompt.conflicts.map((c) => {
        const holder = holderProject(c, prompt.projectName, projects);
        if (holder) return displayNameForProjectName(holder.name, projects);
        if (c.lpmProject) return peerRawName(c.lpmProject);
        return c.pid > 0 && c.process ? c.process : `what holds port ${c.port}`;
      }),
    ),
  ];

  const go = () => {
    useAppStore.getState().cancelPortConflict();
    void startWithout(prompt.projectName, rest, leftOut);
  };

  return (
    <div className="mt-3 rounded-lg bg-[var(--bg-secondary)] px-3.5 py-3">
      <p className="text-sm font-medium text-[var(--text-primary)]">Start without {listPhrase(leftOut)}</p>
      <p className="mt-0.5 text-xs leading-snug text-[var(--text-muted)]">
        {listPhrase(starts)} {starts.length > 1 ? "start" : "starts"}, and {listPhrase(holders)}{" "}
        {holders.length > 1 ? "keep" : "keeps"} running.
      </p>
      <button
        onClick={go}
        disabled={busy}
        className="mt-2.5 rounded-lg bg-[var(--text-primary)] px-3 py-1.5 text-xs font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-90 disabled:opacity-40"
      >
        Start the rest
      </button>
    </div>
  );
}
