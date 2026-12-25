import type { PlannedMove } from "../agentMovePlan";

// The agents a move would take, then the ones that stay and why.
export function MoveAgentsList({ agents }: { agents: PlannedMove[] }) {
  return (
    <ul className="mt-3 max-h-[40vh] divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)]">
      {agents.map(({ terminalId, title, projectLabel, state, stays }) => (
        <li key={terminalId} className="flex items-baseline gap-2 px-2.5 py-1.5 text-[13px]">
          <span
            title={title}
            className={`min-w-0 truncate ${stays ? "text-[var(--text-muted)]" : "font-medium text-[var(--text-primary)]"}`}
          >
            {title}
          </span>
          <span title={projectLabel} className="min-w-0 truncate text-xs text-[var(--text-muted)]">
            {projectLabel}
          </span>
          <span
            title={stays?.why}
            className={`ml-auto shrink-0 pl-2 text-xs ${stays ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]"}`}
          >
            {stays?.note ?? state}
          </span>
        </li>
      ))}
    </ul>
  );
}
