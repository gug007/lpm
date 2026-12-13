import type { ReactNode } from "react";

export function PreviewStrip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      data-on-dark
      role="group"
      aria-label={label}
      className="rounded-xl border border-white/10 bg-[#080808] px-3 py-2 font-mono text-[12px] leading-5 text-zinc-300"
    >
      {children}
    </div>
  );
}
