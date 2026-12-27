import { useAgentProblems } from "../store/agentProblems";
import { useAppStore } from "../store/app";
import { useTerminalTargets } from "../store/terminalTargets";
import { BoardFailureActions } from "./board/BoardFailureActions";

const TONE = {
  problem: "border-[var(--accent-red)]/30 bg-[var(--accent-red)]/[0.06]",
  limit: "border-[var(--accent-amber)]/30 bg-[var(--accent-amber)]/[0.06]",
};

interface SidebarAgentProblemProps {
  projectName: string;
  terminalId: string;
  lead: string;
}

/** Under a task that stopped on a problem: what its agent says went wrong, and
 *  the way to have it go on from here. */
export function SidebarAgentProblem({ projectName, terminalId, lead }: SidebarAgentProblemProps) {
  const isRemote = useAppStore((s) => s.projects.find((p) => p.name === projectName)?.isRemote ?? false);
  const problem = useAgentProblems((s) => s.byTerminal[terminalId]);
  // Absent for a tab this window never opened, which can't be told anything.
  const target = useTerminalTargets((s) => s.byProject[projectName]?.find((t) => t.id === terminalId));
  if (problem?.text === undefined) return null;
  const text = problem.text ?? problem.limit?.headline;
  const tellable = target && !target.ended;
  if (!text && !tellable) return null;
  return (
    <div className={`${lead} pb-1.5 pr-2`} data-agent-problem={terminalId}>
      <div
        className={`ml-4 flex flex-col gap-1.5 rounded-md border px-2 py-1.5 ${problem.limit ? TONE.limit : TONE.problem}`}
      >
        <div
          title={text}
          className="line-clamp-4 text-[11.5px] font-medium leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]"
        >
          {text ?? "The turn stopped on an error"}
        </div>
        {tellable && (
          <BoardFailureActions
            project={{ name: projectName, isRemote }}
            target={target}
            atLimit={problem.limit !== undefined}
          />
        )}
      </div>
    </div>
  );
}
