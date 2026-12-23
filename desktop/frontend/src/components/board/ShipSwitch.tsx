import type { ReactNode } from "react";
import { Toggle } from "../ui/Toggle";

interface ShipSwitchProps {
  label: ReactNode;
  /** The label in one string, for the switch itself. */
  name: string;
  /** What it will do, or why it can't be used here. */
  note: string;
  on: boolean;
  /** It can't be used here, which `note` says. */
  blocked: boolean;
  onChange: (on: boolean) => void;
}

/** One step the ship window can take after the pull request is open. */
export function ShipSwitch({ label, name, note, on, blocked, onChange }: ShipSwitchProps) {
  return (
    <div className="flex items-start gap-3 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className={`text-[13px] ${blocked ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"}`}>
          {label}
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-[var(--text-muted)]">{note}</p>
      </div>
      <Toggle enabled={on && !blocked} disabled={blocked} onChange={onChange} aria-label={name} />
    </div>
  );
}
