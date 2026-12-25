import { useRef, useState, type SyntheticEvent } from "react";
import { effectiveLevel, type ProjectNotify } from "../projectNotify";
import type { NotifyTarget } from "../projectNotifyActions";
import { LEVEL_ICON } from "../projectNotifyIcons";
import { SidebarNotifyMenu } from "./SidebarNotifyMenu";

interface SidebarNotifyBellProps {
  target: NotifyTarget;
  label: string;
  policy: ProjectNotify;
  what: string;
  now: number;
}

const quiet = (e: SyntheticEvent) => e.stopPropagation();

// The bell as a button, whose menu undoes what it shows. Pressing it neither
// selects nor drags the row it is on.
export function SidebarNotifyBell({ target, label, policy, what, now }: SidebarNotifyBellProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const Icon = LEVEL_ICON[effectiveLevel(policy, now)];
  return (
    <>
      <button
        ref={ref}
        type="button"
        title={what}
        aria-label={`${what}: ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((was) => !was);
        }}
        onDoubleClick={quiet}
        onPointerDown={quiet}
        className={`-mx-1 flex h-5 w-5 shrink-0 items-center justify-center rounded outline-none transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] ${
          open ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
        }`}
      >
        <Icon size={11} strokeWidth={1.75} aria-hidden />
      </button>
      {open && ref.current && (
        <SidebarNotifyMenu
          anchor={ref.current}
          target={target}
          label={label}
          policy={policy}
          now={now}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
