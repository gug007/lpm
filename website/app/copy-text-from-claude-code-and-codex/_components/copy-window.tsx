import type { ReactNode } from "react";

const LIGHT = "h-3 w-3 shrink-0 rounded-full";

// A dark app window that grows with what it holds, so both sides of the paste
// test line up on their content rather than a fixed height.
export function CopyWindow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl bg-[#1a1a1a] text-[#e5e5e5] ring-1 ring-black/10 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.5)] dark:ring-white/10 dark:shadow-[0_24px_60px_-28px_rgba(0,0,0,0.9)]">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-[#2a2a2a] bg-[#1e1e1e] px-3.5">
        <span aria-hidden className={`${LIGHT} bg-[#ff5f57]`} />
        <span aria-hidden className={`${LIGHT} bg-[#febc2e]`} />
        <span aria-hidden className={`${LIGHT} bg-[#28c840]`} />
        <span className="mr-[52px] min-w-0 flex-1 truncate text-center text-[12.5px] font-semibold text-[#b3b3b3]">
          {title}
        </span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
