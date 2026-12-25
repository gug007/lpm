import type { ReactNode } from "react";
import { modalErrorTextClass } from "../../forms/styles";

// A labelled field of the SSH project form. The control inside takes `id`, and
// `<id>-note` names what stands under it.
export function FormField({
  id,
  label,
  optional,
  error,
  note,
  wide,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  note?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
        {label}
        {optional && <span className="font-normal text-[var(--text-muted)]"> (optional)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-note`} role="alert" className={`mt-1 ${modalErrorTextClass}`}>
          {error}
        </p>
      ) : (
        note && (
          <p id={`${id}-note`} className="mt-1 text-[11px] text-[var(--text-muted)]">
            {note}
          </p>
        )
      )}
    </div>
  );
}
