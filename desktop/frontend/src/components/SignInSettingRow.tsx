import type { ReactNode } from "react";

// One setting of a login being saved, summed up in a line, with a button that
// opens its choice in place.
export function SignInSettingRow({
  icon,
  label,
  value,
  open,
  onToggle,
  disabled,
  children,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  open: boolean;
  onToggle: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-[var(--border)] px-3 py-2.5 first:border-t-0">
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-hover)] text-[var(--text-secondary)]"
        >
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] leading-4 text-[var(--text-muted)]">
            {label}
          </p>
          <div className="text-[13px] leading-[18px] text-[var(--text-primary)]">
            {value}
          </div>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? `Done with ${label}` : `Change ${label}`}
          disabled={disabled}
          onClick={onToggle}
          className="shrink-0 rounded-md px-1.5 py-1 text-[12px] font-medium text-[var(--accent-blue)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
        >
          {open ? "Done" : "Change"}
        </button>
      </div>
      {open && <div className="mt-2.5 pl-[38px]">{children}</div>}
    </div>
  );
}
