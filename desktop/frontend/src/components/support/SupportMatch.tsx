import { Check, CircleCheck, CircleDot, GitMerge, GitPullRequest } from "lucide-react";
import { plural } from "../../projectArchive";
import { relativeAgo } from "../../relativeTime";
import { useUpdateInstallState } from "../../store/updateInstall";
import type { FixedReport, SupportChat, SupportReport } from "../../support/supportChatStore";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";
import { SupportReportRow } from "./SupportReportRow";
import { SupportUpdateButton } from "./SupportUpdateButton";

const LABEL = "text-[11px] font-semibold tracking-[0.04em] text-[var(--text-muted)]";

function openState(report: SupportReport): string {
  if (report.pull) return "Open pull request · a fix is waiting for review";
  return report.comments ? `Open · ${plural(report.comments, "comment")}` : "Open";
}

function fixedState(fixed: FixedReport): string {
  const when = `${fixed.pull ? "Merged" : "Closed as fixed"} ${relativeAgo(Date.parse(fixed.at) / 1000)}`;
  return fixed.version ? `${when} · in lpm ${fixed.version}` : when;
}

function fixedSays(fixed: FixedReport, current?: string): string {
  if (!fixed.version) return "A fix for this is already merged, and it comes with the next lpm.";
  const yours = current && current !== "dev" ? ` You have ${current},` : "";
  if (fixed.update) {
    const to = fixed.update === fixed.version ? "" : ` to ${fixed.update}`;
    return `This is fixed in lpm ${fixed.version}.${yours ? `${yours} so updating${to}` : ` Updating${to}`} brings the fix.`;
  }
  if (fixed.beta) return `This is fixed in lpm ${fixed.version}, a Beta build. It reaches Stable with a coming release.`;
  return `This is fixed in lpm ${fixed.version}.${yours ? `${yours} so an update brings the fix.` : ""}`;
}

// The same report already on lpm's GitHub, found before anything was copied.
// One fixed in a newer lpm offers the update; an open one is joined, which
// helps the fix land sooner. Either way the user can still go on with theirs.
export function SupportMatch({
  chat,
  onJoin,
  onKeepGoing,
}: {
  chat: SupportChat;
  onJoin: () => void;
  onKeepGoing: () => void;
}) {
  const { match: open, fixed, searchSeconds: seconds } = chat;
  const updateError = useUpdateInstallState((s) => s.error);
  const update = fixed?.update;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Check size={13} className="text-[var(--accent-green-text)]" aria-hidden="true" />
        {fixed ? "Searched lpm's issues, pull requests and releases" : "Searched lpm's issues and pull requests"}
        {seconds ? ` · ${seconds} s` : ""}
      </div>
      <p className="text-[13.5px] leading-[1.55] text-[var(--text-primary)]">
        {fixed
          ? fixedSays(fixed, chat.version)
          : "This looks like one others reported. Adding your details there helps the fix land sooner, and you'll hear when it ships."}
      </p>
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
        {fixed && (
          <div className="flex flex-col gap-1.5">
            <span className={LABEL}>{fixed.version ? "Fixed in a newer lpm" : "Fixed, not in a release yet"}</span>
            <SupportReportRow
              icon={fixed.pull ? GitMerge : CircleCheck}
              tone="text-[var(--accent-violet-text)]"
              report={fixed}
              meta={fixedState(fixed)}
            />
          </div>
        )}
        {open && (
          <div className={`flex flex-col gap-1.5 ${fixed ? "border-t border-[var(--border)] pt-3" : ""}`}>
            <span className={LABEL}>{fixed ? "Also close" : "Already reported on GitHub"}</span>
            <SupportReportRow
              icon={open.pull ? GitPullRequest : CircleDot}
              tone="text-[var(--accent-green-text)]"
              report={open}
              meta={openState(open)}
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {update ? (
          <SupportUpdateButton version={update} report={chat.report} />
        ) : (
          open && (
            <button type="button" onClick={onJoin} className={BTN_PRIMARY}>
              Add my details to #{open.number}
            </button>
          )
        )}
        <button type="button" onClick={onKeepGoing} className={BTN_SECONDARY}>
          Mine is different, keep going
        </button>
      </div>
      {update && updateError && <p className="text-xs text-[var(--accent-red-text)]">{updateError}</p>}
    </div>
  );
}
