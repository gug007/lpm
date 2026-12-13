import type { ReactNode } from "react";

const GLOW = {
  claude: "shadow-[0_18px_48px_-28px_rgba(217,119,87,0.6)]",
  codex: "shadow-[0_18px_48px_-28px_rgba(16,163,127,0.6)]",
};

export function PreviewWindow({
  title,
  agent,
  children,
}: {
  title: string;
  agent: "claude" | "codex";
  children: ReactNode;
}) {
  return (
    <div
      data-on-dark
      className={`overflow-hidden rounded-2xl border border-white/10 bg-[#080808] ${GLOW[agent]}`}
    >
      <div className="flex h-9 items-center gap-3 border-b border-white/[0.08] px-4">
        <div className="flex w-12 shrink-0 gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        </div>
        <span className="min-w-0 flex-1 truncate text-center font-mono text-[11px] text-zinc-500">
          {title}
        </span>
        <span className="inline-flex w-12 shrink-0 items-center justify-end gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
          Live
        </span>
      </div>
      <div className="px-4 pb-4 pt-3 font-mono text-[12px] leading-5 text-zinc-300 sm:px-5">
        {children}
      </div>
    </div>
  );
}
