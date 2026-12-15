import { Clock, GitFork, MessageSquare } from "lucide-react";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { checksLabel } from "../../prChecks";
import { prLook } from "../../prLook";
import { openCommentsLabel, pullChecks, type ProjectPull } from "../../pulls";
import { fullStamp, relativeTime } from "../../relativeTime";
import { usePulls } from "../../store/pulls";
import { checkStateIcon } from "../ChecksButton";
import { PullAction } from "./PullAction";

interface PullRowProps {
  pull: ProjectPull;
  projectName: string;
  canCheckOut: boolean;
  onRead: (pull: ProjectPull) => void;
}

const FACT = "inline-flex shrink-0 items-center gap-1 whitespace-nowrap";

export function PullRow({ pull, projectName, canCheckOut, onRead }: PullRowProps) {
  const failed = usePulls((s) => {
    const checkout = s.projects[projectName]?.checkouts[pull.number];
    return checkout?.state === "failed" ? checkout.error : "";
  });
  const note = usePulls((s) => {
    const last = s.projects[projectName]?.note;
    return last?.number === pull.number ? last.text : "";
  });
  const { Icon, color, label } = prLook({ state: "OPEN", isDraft: pull.isDraft });
  const checks = pullChecks(pull);

  return (
    <li className="flex items-center gap-2.5 px-4 py-2 transition-colors hover:bg-[var(--bg-hover)]">
      <Icon size={14} style={{ color }} aria-label={label} className="shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-[12px] tabular-nums text-[var(--text-muted)]">#{pull.number}</span>
          <button
            type="button"
            onClick={() => BrowserOpenURL(pull.url)}
            title={`${pull.title}\nOpen on GitHub`}
            className="min-w-0 truncate text-left text-[13px] font-medium text-[var(--text-primary)] underline-offset-[3px] hover:underline"
          >
            {pull.title}
          </button>
          {pull.isDraft && (
            <span className="shrink-0 rounded-full bg-[var(--bg-active)] px-[7px] py-px text-[11px] text-[var(--text-secondary)]">
              Draft
            </span>
          )}
          {pull.fromFork && (
            <span
              title="From a fork. In a copy on its branch, lpm installs and trusts nothing in it for you."
              className="inline-flex shrink-0 items-center gap-1 self-center text-[11px] text-[var(--accent-purple)]"
            >
              <GitFork size={11} />
              Fork
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-muted)]">
          <span className="shrink-0">{pull.mine ? "you" : pull.author}</span>
          <span className="relative top-px min-w-0 truncate font-mono text-[11px]" title={pull.branch}>
            {pull.branch}
          </span>
          {checks && (
            <span className={FACT}>
              {checkStateIcon(checks.verdict)}
              {checksLabel(checks)}
            </span>
          )}
          {pull.openComments > 0 && (
            <span className={FACT}>
              <MessageSquare size={12} />
              {openCommentsLabel(pull.openComments)}
            </span>
          )}
          <span className={FACT} title={`Opened ${fullStamp(pull.createdAt)}`}>
            <Clock size={12} />
            {relativeTime(pull.createdAt)}
          </span>
        </div>
        {failed && (
          <p role="alert" className="select-text text-[12px] leading-snug text-[var(--accent-red-text)]">
            {failed}
          </p>
        )}
        {note && (
          <p role="status" className="text-[12px] leading-snug text-[var(--accent-blue-text)]">
            {note}
          </p>
        )}
      </div>
      <PullAction pull={pull} projectName={projectName} canCheckOut={canCheckOut} onRead={onRead} />
    </li>
  );
}
