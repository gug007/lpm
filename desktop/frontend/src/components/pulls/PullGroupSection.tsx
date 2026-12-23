import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { ProjectPull, PullGroup } from "../../pulls";
import { PullRow } from "./PullRow";

interface PullGroupSectionProps {
  group: PullGroup;
  projectName: string;
  canCheckOut: boolean;
  onRead: (pull: ProjectPull) => void;
}

export function PullGroupSection({ group, projectName, canCheckOut, onRead }: PullGroupSectionProps) {
  const [open, setOpen] = useState(true);
  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-[7px] px-4 pb-1.5 pt-3.5 text-left text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
      >
        <ChevronRight size={12} className={`transition-transform ${open ? "rotate-90" : ""}`} />
        {group.label}
        <span className="font-normal tabular-nums text-[var(--text-muted)]">{group.rows.length}</span>
      </button>
      {open && (
        <ul>
          {group.rows.map(({ pull, depth }) => (
            <PullRow
              key={pull.number}
              pull={pull}
              depth={depth}
              projectName={projectName}
              canCheckOut={canCheckOut}
              onRead={onRead}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
