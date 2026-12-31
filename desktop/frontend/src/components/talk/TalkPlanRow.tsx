import type { ReactNode } from "react";
import { Check, Loader2, X } from "lucide-react";
import type { TalkRowStatus } from "../../talk/progress";

export type { TalkRowStatus } from "../../talk/progress";

interface TalkPlanRowProps {
  icon: ReactNode;
  status: TalkRowStatus;
  // The last row has no line running down to a next one.
  last: boolean;
  // What the step does, and the thing it does it to: each a menu or a field
  // until the plan runs.
  title: ReactNode;
  children: ReactNode;
  // What it comes down to, in a line of its own: an action's command.
  detail?: ReactNode;
  // A line under the row: why it failed.
  note?: ReactNode;
}

// One line of the plan: what happens, and to what.
export function TalkPlanRow({ icon, status, last, title, children, detail, note }: TalkPlanRowProps) {
  const tile =
    status === "done" ? (
      <Check size={14} className="text-[var(--accent-green)]" />
    ) : status === "running" ? (
      <Loader2 size={14} className="animate-spin text-[var(--accent-blue)]" />
    ) : status === "failed" ? (
      <X size={14} className="text-[var(--accent-red)]" />
    ) : (
      icon
    );
  return (
    <li className="flex items-stretch gap-3">
      <div aria-hidden className="flex shrink-0 flex-col items-center">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] text-[var(--text-secondary)]">
          {tile}
        </span>
        {!last && <span className="min-h-3 w-px flex-1 bg-[var(--border)]" />}
      </div>
      <div className={`flex min-w-0 flex-1 items-start gap-3 ${last ? "" : "pb-3"}`}>
        <span className="flex h-7 w-[72px] shrink-0 items-center text-xs text-[var(--text-muted)]">{title}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-h-7 min-w-0 items-center">{children}</div>
          {detail}
          {note && <p className="break-words text-[11px] leading-4 text-[var(--accent-red-text)]">{note}</p>}
        </div>
      </div>
    </li>
  );
}
