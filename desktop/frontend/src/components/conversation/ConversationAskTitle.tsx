import type { ReactNode } from "react";

/** What a question card asks, with what its first line ends on when this is it. */
export function ConversationAskTitle({ end, children }: { end?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
        {children}
      </p>
      {end && <div className="-my-[3px] shrink-0">{end}</div>}
    </div>
  );
}
