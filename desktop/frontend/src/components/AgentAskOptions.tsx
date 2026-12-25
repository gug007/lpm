import { Square, SquareCheck } from "lucide-react";
import { keyLabel, toggles, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { useAnswerClick } from "../hooks/useAnswerClick";

interface AgentAskOptionsProps {
  dialog: AgentDialog;
  disabled: boolean;
  onPick: (option: AgentDialogOption) => void;
  /** How a choice is drawn; `primary` is the one most likely wanted. */
  className: (primary: boolean) => string;
}

/** A question's choices as buttons, and for a pick-many one the Submit that
 *  moves on. */
export function AgentAskOptions({ dialog, disabled, onPick, className }: AgentAskOptionsProps) {
  const counts = useAnswerClick(dialog);
  const choices = dialog.submit ? [...dialog.options, dialog.submit] : dialog.options;
  const primary = dialog.submit ?? dialog.options[0];
  return choices.map((option) => (
    <button
      key={option.key}
      type="button"
      disabled={disabled}
      title={option.description ? `${option.label}\n${option.description}` : option.label}
      onClick={(e) => counts(e, option) && onPick(option)}
      aria-pressed={toggles(option) ? option.checked : undefined}
      className={className(option === primary)}
    >
      <span className="shrink-0 self-start tabular-nums opacity-85">{keyLabel(option)}</span>
      <span className="min-w-0 [overflow-wrap:anywhere]">{option.label}</span>
      {toggles(option) &&
        (option.checked ? (
          <SquareCheck size={11} aria-hidden="true" className="ml-auto shrink-0" />
        ) : (
          <Square size={11} aria-hidden="true" className="ml-auto shrink-0 opacity-60" />
        ))}
    </button>
  ));
}
