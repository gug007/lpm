import { ChevronDown, Pause } from "lucide-react";
import { useRef, useState } from "react";
import type { JobInfo } from "../../../jobsFormat";
import { pauseChoices } from "../../../jobsPause";
import { BTN_SECONDARY } from "../../ui/buttons";
import { ContextMenuItem } from "../../ui/ContextMenuItem";
import { ContextMenuShell } from "../../ui/ContextMenuShell";

interface JobPauseMenuProps {
  jobs: JobInfo[];
  onPause: (until: number | undefined) => void;
}

// Holds every automation for a while, saying what each choice skips.
export function JobPauseMenu({ jobs, onPause }: JobPauseMenuProps) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className={`${BTN_SECONDARY} flex items-center gap-1.5 whitespace-nowrap ${open ? "bg-[var(--bg-active)]" : ""}`}
      >
        <Pause size={12} />
        Pause all
        <ChevronDown size={12} className="text-[var(--text-muted)]" />
      </button>
      {open && button.current && (
        <ContextMenuShell anchor={button.current} align="end" minWidth={212} onClose={() => setOpen(false)}>
          {pauseChoices(jobs).map(({ label, note, until }) => (
            <ContextMenuItem
              key={label}
              label={label}
              description={note}
              onClick={() => {
                setOpen(false);
                onPause(until);
              }}
            />
          ))}
        </ContextMenuShell>
      )}
    </>
  );
}
