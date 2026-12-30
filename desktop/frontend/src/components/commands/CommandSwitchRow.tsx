import type { LucideIcon } from "lucide-react";
import { FIELD_CLASS } from "../ui/fields";
import { Switch } from "../ui/Switch";

interface CommandSwitchRowProps {
  icon: LucideIcon;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  // What the choice will do, or needs, said under the row.
  notes?: { text: string; warns?: boolean }[];
}

/** One switch of a skill, as wide as its other fields. */
export function CommandSwitchRow({ icon: Icon, label, hint, checked, onChange, notes = [] }: CommandSwitchRowProps) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`${FIELD_CLASS} flex items-center gap-2 px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]`}
      >
        <Icon size={14} className={`shrink-0 ${checked ? "text-[var(--accent-blue)]" : "text-[var(--text-muted)]"}`} />
        <span className="min-w-0 flex-1 truncate" title={hint}>
          {label}
          <span className="ml-2 text-[var(--text-muted)]">{hint}</span>
        </span>
        <Switch checked={checked} />
      </button>
      {notes.map(({ text, warns }) => (
        <p
          key={text}
          className={`text-[11.5px] leading-relaxed ${warns ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}
        >
          {text}
        </p>
      ))}
    </div>
  );
}
