import { peerRawName } from "../peer/markers";
import { holderProject, stopsLine } from "../portConflictHolder";
import { useAppStore, type PortConflictPrompt } from "../store/app";
import { PortHolderPlace } from "./PortHolderPlace";
import { displayNameForProjectName } from "./ProjectNameDisplay";

interface PortConflictRowProps {
  conflict: PortConflictPrompt["conflicts"][number];
  // The project that wants the port.
  projectName: string;
}

// A taken port in the port conflict dialog: what wants it, what holds it, and
// all that stops with a holder that is one of your projects.
export function PortConflictRow({ conflict: c, projectName }: PortConflictRowProps) {
  const projects = useAppStore((s) => s.projects);
  const holder = holderProject(c, projectName, projects);
  const label = holder ? displayNameForProjectName(holder.name, projects) : peerRawName(c.lpmProject);
  return (
    <div className="rounded-lg bg-[var(--bg-secondary)] px-3.5 py-2.5">
      <div className="flex items-center gap-2.5">
        <span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">{c.port}</span>
        <span className="text-xs text-[var(--text-muted)]">{c.service}</span>
      </div>
      <p className="mt-0.5 text-xs">
        <span className="text-[var(--text-muted)]">used by </span>
        <span className="text-[var(--text-secondary)]">{c.description}</span>
      </p>
      {c.lpmProject ? (
        <p className="mt-1.5 text-xs leading-snug text-[var(--text-primary)]">{stopsLine(label, holder)}</p>
      ) : (
        <PortHolderPlace folder={c.folder ?? ""} startedAt={c.startedAt ?? 0} />
      )}
    </div>
  );
}
