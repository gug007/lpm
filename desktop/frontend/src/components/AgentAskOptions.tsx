import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { useAnswerClick } from "../hooks/useAnswerClick";
import { AgentAskOption } from "./AgentAskOption";

interface AgentAskOptionsProps {
  dialog: AgentDialog;
  disabled: boolean;
  onPick: (option: AgentDialogOption) => void;
  explain?: boolean;
  /** How a choice is drawn; `primary` is the one most likely wanted. */
  className: (primary: boolean) => string;
}

/** A question's choices as buttons, and for a pick-many one the Submit that
 *  moves on. */
export function AgentAskOptions({ dialog, disabled, onPick, explain, className }: AgentAskOptionsProps) {
  const counts = useAnswerClick(dialog);
  const choices = dialog.submit ? [...dialog.options, dialog.submit] : dialog.options;
  const primary = dialog.submit ?? dialog.options[0];
  return choices.map((option) => (
    <AgentAskOption
      key={option.key}
      option={option}
      disabled={disabled}
      explain={explain}
      onClick={(e) => counts(e, option) && onPick(option)}
      className={className(option === primary)}
    />
  ));
}
