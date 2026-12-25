import { useState } from "react";
import type { main } from "../../../bridge/models";
import { modalInputClass } from "../../forms/styles";
import { useOutsideClick } from "../../hooks/useOutsideClick";
import { CheckIcon, ChevronDownIcon, ServerIcon } from "../icons";

export const MANUAL_HOST = "__manual__";

// The servers in this computer's SSH config, or one typed by hand. `value` is a
// server's name there, MANUAL_HOST, or "" before anything is picked.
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

  const match = hosts.find((h) => h.name === value);
  const manual = value === MANUAL_HOST;
  const label = manual
    ? "Enter manually…"
    : match
      ? match.user
        ? `${match.name} — ${match.user}`
        : match.name
      : "";

  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className="mt-4">
      <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Connect to Host…</label>
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          disabled={disabled}
          className={`${modalInputClass} flex items-center justify-between text-left ${open ? "border-[var(--accent-cyan)]" : ""}`}
        >
          <span className={label ? "" : "text-[var(--text-muted)]"}>{label || "Select a host…"}</span>
          <span className={`text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}>
            <ChevronDownIcon />
          </span>
        </button>
        {open && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-md border border-[var(--border)] bg-[var(--bg-primary)] py-1 shadow-xl">
            {hosts.map((h) => (
              <button
                key={h.name}
                type="button"
                onClick={() => choose(h.name)}
                className={`group flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bg-hover)] ${value === h.name ? "bg-[var(--bg-hover)]" : ""}`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-secondary)] text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                  <ServerIcon />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="text-[var(--text-primary)]">{h.name}</span>
                  {h.user && (
                    <span className="text-[var(--text-muted)]">
                      {" — "}
                      {h.user}
                    </span>
                  )}
                </span>
                {value === h.name && (
                  <span className="text-[var(--text-primary)]">
                    <CheckIcon />
                  </span>
                )}
              </button>
            ))}
            <div className="my-1 border-t border-[var(--border)]" />
            <button
              type="button"
              onClick={() => choose(MANUAL_HOST)}
              className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bg-hover)] ${manual ? "bg-[var(--bg-hover)]" : ""}`}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)]">
                +
              </span>
              <span className="flex-1 text-[var(--text-secondary)]">Enter manually…</span>
              {manual && (
                <span className="text-[var(--text-primary)]">
                  <CheckIcon />
                </span>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
