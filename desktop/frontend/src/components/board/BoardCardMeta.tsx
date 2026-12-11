import { useSidebarRowLayout } from "../../hooks/useSidebarRowLayout";
import { checksLabel, type ChecksVerdict } from "../../prChecks";
import { onDefaultBranch, rowBranch, rowChecks, rowPr } from "../../sidebarRowDetails";
import { useBranchPr } from "../../store/branchPr";
import { useOriginStatus } from "../../store/originStatus";
import { useRowStats } from "../../store/rowStats";
import type { ProjectInfo } from "../../types";
import { RowBranch } from "../RowBranch";
import { RowChanges } from "../RowChanges";
import { SidebarRowPr } from "../SidebarRowPr";

const CHECKS_COLOR: Record<ChecksVerdict, string> = {
  fail: "var(--accent-red-text)",
  pending: "var(--accent-amber-text)",
  pass: "var(--accent-green-text)",
};

/** Under a card's title: the copy it runs in, the branch it works on unless
 *  that's the default one, how much is changed there, and its pull request in
 *  the colour of its checks. */
export function BoardCardMeta({ project, projectLabel }: { project: ProjectInfo; projectLabel: string }) {
  const ci = useBranchPr((s) => s.entries[project.root]);
  const stats = useRowStats((s) => s.entries[project.root]);
  const origin = useOriginStatus((s) => s.entries[project.root]);
  const { changesSince } = useSidebarRowLayout();
  const data = { ci, stats, origin };
  const pr = rowPr(data);
  const checks = rowChecks(data);
  const branch = onDefaultBranch(data) ? "" : rowBranch(data);
  return (
    <div className="flex min-w-0 items-center gap-1.5 px-3 pb-2 text-[11px] text-[var(--text-muted)]">
      <span className="min-w-0 truncate">{projectLabel}</span>
      {branch && (
        <>
          <span aria-hidden="true">·</span>
          <RowBranch branch={branch} />
        </>
      )}
      {stats && stats.insertions + stats.deletions > 0 && (
        <>
          <span aria-hidden="true">·</span>
          <RowChanges stats={stats} since={changesSince} />
        </>
      )}
      {pr && (
        <>
          <span aria-hidden="true">·</span>
          <SidebarRowPr
            pr={pr}
            chip={false}
            stateWord={false}
            opens
            color={checks ? CHECKS_COLOR[checks.verdict] : undefined}
            note={checks ? checksLabel(checks) : undefined}
          />
        </>
      )}
    </div>
  );
}
