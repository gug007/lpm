import { useAppStore } from "../store/app";
import { openPortsView } from "./ports/portsActions";
import { Modal } from "./ui/Modal";
import { PortConflictOwnPorts } from "./PortConflictOwnPorts";
import { PortConflictRow } from "./PortConflictRow";
import { PortConflictStartRest } from "./PortConflictStartRest";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { holderProject } from "../portConflictHolder";

export function PortConflictDialog() {
  const portConflict = useAppStore((s) => s.portConflict);
  const busy = useAppStore((s) => s.resolvingPortConflict);
  const projects = useAppStore((s) => s.projects);
  const onCancel = useAppStore((s) => s.cancelPortConflict);
  const onConfirm = useAppStore((s) => s.confirmPortConflict);

  if (!portConflict) return null;

  const { title, conflicts, projectName } = portConflict;
  const hasUnknown = conflicts.some((c) => !c.lpmProject && c.pid <= 0);
  const plural = conflicts.length > 1;
  // One project holds every port: the button says which one it stops.
  const first = conflicts[0]?.lpmProject;
  const only = first && conflicts.every((c) => c.lpmProject === first) ? first : null;
  const holder = only && holderProject(conflicts[0], projectName, projects);
  const stops = holder ? displayNameForProjectName(holder.name, projects) : only;

  return (
    <Modal
      open
      onClose={onCancel}
      closeOnBackdrop={!busy}
      closeOnEscape={!busy}
      contentClassName="w-[440px] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
    >
      <div className="px-6 pt-6 pb-5">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {hasUnknown
            ? "Some ports are held by processes we couldn't identify. Free them manually before continuing."
            : `Stop the ${plural ? "holders" : "holder"} below to start it.`}
        </p>

        <div className="mt-5 max-h-[280px] space-y-1.5 overflow-y-auto">
          {conflicts.map((c) => (
            <PortConflictRow key={`${c.service}-${c.port}`} conflict={c} projectName={projectName} />
          ))}
        </div>
        <PortConflictOwnPorts prompt={portConflict} />
        <PortConflictStartRest prompt={portConflict} />
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border)] bg-[var(--bg-secondary)] px-5 py-3">
        <button
          onClick={() => {
            onCancel();
            openPortsView();
          }}
          disabled={busy}
          className="mr-auto rounded-lg px-2 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          See all ports
        </button>
        <button
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg border border-[var(--border)] px-3.5 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={busy || hasUnknown}
          className="rounded-lg bg-[var(--accent-red)] px-3.5 py-1.5 text-sm font-medium text-white shadow-sm transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? (
            "Stopping…"
          ) : stops ? (
            <span className="flex">
              <span className="whitespace-pre">Stop </span>
              <span className="max-w-[150px] truncate" title={stops}>
                {stops}
              </span>
              <span className="whitespace-pre"> &amp; start</span>
            </span>
          ) : (
            "Stop & start"
          )}
        </button>
      </div>
    </Modal>
  );
}
