import type { PlannedMove } from "../agentMovePlan";
import { CheckboxInput } from "./settings/CheckboxInput";

interface MoveAgentRowProps {
  agent: PlannedMove;
  ticked: boolean;
  onTick: (on: boolean) => void;
}

// One agent of the "Move agents" question: a checkbox when it can go, or why it
// can't.
export function MoveAgentRow({ agent, ticked, onTick }: MoveAgentRowProps) {
  const { title, projectLabel, state, stays } = agent;
  const goes = !stays && ticked;
  const text = (
    <>
      <span
        title={title}
        className={`min-w-0 truncate ${
          stays
            ? "text-[var(--text-muted)]"
            : goes
              ? "font-medium text-[var(--text-primary)]"
              : "text-[var(--text-secondary)]"
        }`}
      >
        {title}
      </span>
      <span title={projectLabel} className="min-w-0 truncate text-xs text-[var(--text-muted)]">
        {projectLabel}
      </span>
      <span
        title={stays?.why}
        className={`ml-auto shrink-0 pl-2 text-xs ${goes ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"}`}
      >
        {stays?.note ?? (goes ? state : "Stays here")}
      </span>
    </>
  );
  return (
    <li className="text-[13px]">
      {stays ? (
        <div className="flex items-center gap-2 px-2.5 py-1.5">{text}</div>
      ) : (
        <label className="flex cursor-pointer items-center gap-2 px-2.5 py-1.5">
          <CheckboxInput checked={ticked} onChange={onTick} aria-label={`Move ${title} in ${projectLabel}`} />
          {text}
        </label>
      )}
    </li>
  );
}
