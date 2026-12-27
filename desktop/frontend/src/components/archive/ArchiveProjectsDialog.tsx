import { copiesWord, plural } from "../../projectArchive";
import type { ArchiveAsk } from "../../store/projectArchive";
import { ConfirmDialog } from "../ui/ConfirmDialog";

interface ArchiveProjectsDialogProps {
  projects: ArchiveAsk[];
  // Where they can be brought back from.
  where: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Asks once before several projects are archived, listing each with what
 *  archiving it stops. */
export function ArchiveProjectsDialog({ projects, where, onCancel, onConfirm }: ArchiveProjectsDialogProps) {
  const sum = (of: (p: ArchiveAsk) => number) => projects.reduce((n, p) => n + of(p), 0);
  const running = projects.some((p) => p.preview.running);
  const terminals = sum((p) => p.terminals);
  const copies = sum((p) => p.preview.copies);
  const automations = sum((p) => p.preview.automations);
  const stops = [
    running ? "stops the services that run" : "",
    terminals > 0 ? `closes ${plural(terminals, "terminal")}` : "",
  ].filter(Boolean);

  return (
    <ConfirmDialog
      open
      title={`Archive ${projects.length} projects?`}
      confirmLabel={stops.length > 0 ? "Stop and archive" : `Archive ${projects.length}`}
      onCancel={onCancel}
      onConfirm={onConfirm}
      body={
        <div className="flex flex-col gap-2">
          <p>
            They leave the sidebar. Their setup, notes and folders stay as they are.
            {copies > 0 && ` ${copiesWord(copies)} ${copies === 1 ? "is" : "are"} archived with them.`}
          </p>
          <ul className="my-1 max-h-48 overflow-y-auto rounded-lg border border-[var(--border)] py-1">
            {projects.map((p) => (
              <li key={p.name} className="flex items-center gap-3 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-primary)]">{p.label}</span>
                {p.terminals > 0 && (
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{plural(p.terminals, "terminal")}</span>
                )}
                {p.preview.running && (
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-[var(--accent-green)]" />
                    Running
                  </span>
                )}
              </li>
            ))}
          </ul>
          {stops.length > 0 && <p>Archiving {stops.join(" and ")}.</p>}
          {automations > 0 && (
            <p>
              {automations === 1 ? "Their automation pauses" : `Their ${automations} automations pause`} until you
              unarchive them.
            </p>
          )}
          <p>
            You can unarchive them anytime from <span className="font-medium text-[var(--text-primary)]">{where}</span>.
          </p>
        </div>
      }
    />
  );
}
