import { Square, SquareCheck } from "lucide-react";
import type { MouseEvent } from "react";
import { keyLabel, toggles, type AgentDialogOption } from "../agentDialog";

export interface AgentAskOptionProps {
  option: AgentDialogOption;
  disabled: boolean;
  /** Where the agent's explanation of the choice goes; without it, only the
   *  tooltip has it. */
  explain?: "under" | "beside";
  className: string;
  onClick: (e: MouseEvent) => void;
}

/** One of a question's choices, as a button. */
export function AgentAskOption({ option, disabled, explain, className, onClick }: AgentAskOptionProps) {
  const { label, description } = option;
  return (
    <button
      type="button"
      disabled={disabled}
      title={description ? `${label}\n${description}` : label}
      onClick={onClick}
      aria-pressed={toggles(option) ? option.checked : undefined}
      className={className}
    >
      <span className="shrink-0 self-start tabular-nums opacity-85">{keyLabel(option)}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {label}
        {explain === "under" && description && (
          <span className="mt-px line-clamp-2 whitespace-pre-line text-[10.5px] leading-[1.3] opacity-[0.62]">{description}</span>
        )}
      </span>
      {explain === "beside" && description && (
        <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">{description}</span>
      )}
      {toggles(option) &&
        (option.checked ? (
          <SquareCheck size={11} aria-hidden="true" className="ml-auto shrink-0" />
        ) : (
          <Square size={11} aria-hidden="true" className="ml-auto shrink-0 opacity-60" />
        ))}
    </button>
  );
}
