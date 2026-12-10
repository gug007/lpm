import { useState } from "react";
import type { ProjectInfo } from "../../types";
import { ChevronDownIcon, ChevronRightIcon } from "../icons";

/** The projects in the board's scope with no agent at work, folded away under
 *  their count. A click opens the project. */
export function BoardIdleFold({
  projects,
  labelOf,
  onOpen,
}: {
  projects: ProjectInfo[];
  labelOf: (project: ProjectInfo) => string;
  onOpen: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (projects.length === 0) return null;
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-1 rounded px-1 text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
        {projects.length} idle
      </button>
      {open && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {projects.map((project) => (
            <button
              key={project.name}
              type="button"
              onClick={() => onOpen(project.name)}
              className="max-w-[240px] truncate rounded-md border border-[var(--border)] px-2 py-1 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {labelOf(project)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
