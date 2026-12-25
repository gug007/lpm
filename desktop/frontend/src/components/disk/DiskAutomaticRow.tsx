import type { ReactNode } from "react";

export function DiskAutomaticRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-2.5 text-[13px] text-[var(--text-primary)]">
      <span>{label}</span>
      {children}
    </div>
  );
}
