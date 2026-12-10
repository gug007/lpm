import { statusProvider } from "../../agentStatus";
import { checksLabel, type ChecksVerdict } from "../../prChecks";
import { rowChecks, rowPr } from "../../sidebarRowDetails";
import { useBranchPr } from "../../store/branchPr";
import { useOriginStatus } from "../../store/originStatus";
import { useRowStats } from "../../store/rowStats";
import type { SidebarAgentRow } from "../../sidebarAgents";
import type { AICLI, ProjectInfo } from "../../types";
import { SidebarRowPr } from "../SidebarRowPr";
import { AgentGlyph } from "../terminal/AgentGlyph";

const CHECKS_COLOR: Record<ChecksVerdict, string> = {
  fail: "var(--accent-red-text)",
  pending: "var(--accent-amber-text)",
  pass: "var(--accent-green-text)",
};

/** Under a card's title: the copy it runs in, its pull request in the colour of
 *  its checks, and which agent it is. */
export function BoardCardMeta({
  project,
  projectLabel,
  agent,
}: {
  project: ProjectInfo;
  projectLabel: string;
  agent: SidebarAgentRow;
}) {
  const ci = useBranchPr((s) => s.entries[project.root]);
  const stats = useRowStats((s) => s.entries[project.root]);
  const origin = useOriginStatus((s) => s.entries[project.root]);
  const data = { ci, stats, origin };
  const pr = rowPr(data);
  const checks = rowChecks(data);
  const provider = statusProvider(agent.key);
  return (
    <div className="flex min-w-0 items-center gap-1.5 px-3 pb-2 text-[11px] text-[var(--text-muted)]">
      <span className="min-w-0 truncate">{projectLabel}</span>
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
      <span aria-hidden="true">·</span>
      <span className="flex shrink-0 items-center gap-1">
        {provider !== "unknown" && <AgentGlyph agent={provider as AICLI} size={11} />}
        {agent.title !== agent.provider && agent.provider}
      </span>
    </div>
  );
}
