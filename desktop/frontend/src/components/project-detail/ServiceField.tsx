import type { ReactNode } from "react";

// A labelled field of the service form.
export function ServiceField({
  label,
  optional = false,
  hint,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium text-[var(--text-primary)]">
        {label}
        {optional && <span className="ml-1 font-normal text-[var(--text-muted)]">optional</span>}
      </span>
      {children}
      {hint && <span className="mt-1.5 block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}
