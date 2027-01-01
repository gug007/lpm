import { useRef, useState } from "react";
import type { main } from "../../../bridge/models";
import { modalInputClass } from "../../forms/styles";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import { ChevronDownIcon } from "../icons";
import { MANUAL_HOST, SshHostOptions } from "./SshHostOptions";

// The servers in this computer's SSH config, or one typed by hand. `value` is a
// server's name there, MANUAL_HOST, or "" before anything is picked: the list
// stands open then, and folds into a menu once one is.
export function SshHostPicker({
  hosts,
  value,
  disabled,
  onChange,
}: {
  hosts: main.SSHConfigHost[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClick<HTMLDivElement>(() => setOpen(false), open);
  const trigger = useRef<HTMLButtonElement>(null);

  const match = hosts.find((h) => h.name === value);
  const name = match ? (match.user ? `${match.name} — ${match.user}` : match.name) : value;

  const fold = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div className="mt-4">
      <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Server</label>
      {value === "" ? (
        <SshHostOptions
          hosts={hosts}
          value={value}
          onPick={onChange}
          className="max-h-72 rounded-lg bg-[var(--bg-secondary)]"
        />
      ) : (
        <div
          ref={ref}
          className="relative"
          onKeyDown={(e) => {
            if (!open || (e.key !== "Escape" && e.key !== "Tab")) return;
            if (e.key === "Escape") e.stopPropagation();
            fold();
          }}
        >
          <button
            ref={trigger}
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((p) => !p)}
            disabled={disabled}
            className={`${modalInputClass} flex items-center justify-between text-left ${open ? "border-[var(--accent-cyan)]" : ""}`}
          >
            <span className="min-w-0 truncate">{value === MANUAL_HOST ? "Another server…" : name}</span>
            <span className={`text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}>
              <ChevronDownIcon />
            </span>
          </button>
          {open && (
            <SshHostOptions
              hosts={hosts}
              value={value}
              onPick={(next) => {
                onChange(next);
                fold();
              }}
              className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 rounded-md bg-[var(--bg-primary)] shadow-xl"
            />
          )}
        </div>
      )}
    </div>
  );
}
