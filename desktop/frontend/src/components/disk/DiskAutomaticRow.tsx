import type { ReactNode } from "react";

export function DiskAutomaticRow({
  label,
  text,
  warning,
  children,
}: {
  label: string;
  text?: string;
  warning?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-2.5 text-[13px] text-[var(--text-primary)]">
      <span className={text || warning ? "min-w-0 flex-[1_1_12rem]" : undefined}>
        <span className="block">{label}</span>
        {text && <span className="block text-pretty text-[12px] text-[var(--text-muted)]">{text}</span>}
        {warning && <span className="block text-pretty text-[12px] text-[var(--accent-amber-text)]">{warning}</span>}
      </span>
      {children}
    </div>
  );
}
