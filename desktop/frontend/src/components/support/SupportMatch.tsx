import { Check, CircleDot, GitPullRequest } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import type { SupportReport } from "../../support/supportChatStore";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";

function state(report: SupportReport): string {
  if (report.pull) return "Open pull request · a fix is waiting for review";
  if (report.comments === 1) return "Open · 1 comment";
  return report.comments ? `Open · ${report.comments} comments` : "Open";
}

// The same report already on lpm's GitHub, found before anything was copied:
// joining it helps the fix land sooner, and the user can still go on with theirs.
export function SupportMatch({
  report,
  seconds,
  onJoin,
  onKeepGoing,
}: {
  report: SupportReport;
  seconds?: number;
  onJoin: () => void;
  onKeepGoing: () => void;
}) {
  const Icon = report.pull ? GitPullRequest : CircleDot;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Check size={13} className="text-[var(--accent-green-text)]" aria-hidden="true" />
        Searched lpm's issues and pull requests{seconds ? ` · ${seconds} s` : ""}
      </div>
      <p className="text-[13.5px] leading-[1.55] text-[var(--text-primary)]">
        This looks like one others reported. Adding your details there helps the fix land sooner, and you'll hear
        when it ships.
      </p>
      <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] px-4 py-3">
        <span className="text-[11px] font-semibold tracking-[0.04em] text-[var(--text-muted)]">
          Already reported on GitHub
        </span>
        <button
          type="button"
          onClick={() => BrowserOpenURL(report.url)}
          className="flex min-w-0 items-start gap-2 text-left text-[13.5px] font-medium text-[var(--text-primary)] hover:underline"
        >
          <Icon size={15} className="mt-[3px] shrink-0 text-[var(--accent-green-text)]" aria-hidden="true" />
          <span className="min-w-0 break-words">
            <span className="text-[var(--text-muted)]">#{report.number}</span> {report.title}
          </span>
        </button>
        <span className="pl-[23px] text-xs text-[var(--text-muted)]">{state(report)}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onJoin} className={BTN_PRIMARY}>
          Add my details to #{report.number}
        </button>
        <button type="button" onClick={onKeepGoing} className={BTN_SECONDARY}>
          Mine is different, keep going
        </button>
      </div>
    </div>
  );
}
