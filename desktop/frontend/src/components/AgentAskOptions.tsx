import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { askDraftKey } from "../askDrafts";
import { useAnswerClick } from "../hooks/useAnswerClick";
import { AgentAskOption, type AgentAskOptionProps } from "./AgentAskOption";
import { AgentAskOwnAnswer } from "./AgentAskOwnAnswer";

interface AgentAskOptionsProps {
  terminalId: string;
  dialog: AgentDialog;
  disabled: boolean;
  onPick: (option: AgentDialogOption) => void;
  /** Sends words of one's own for a choice that takes them, which then shows as
   *  a field; without it, picking that choice goes to the agent to write there. */
  onWrite?: (option: AgentDialogOption, text: string) => void;
  explain?: AgentAskOptionProps["explain"];
  /** How a choice is drawn; `primary` is the one most likely wanted. */
  className: (primary: boolean) => string;
}

/** A question's choices as buttons, and for a pick-many one the Submit that
 *  moves on. */
export function AgentAskOptions({
  terminalId,
  dialog,
  disabled,
  onPick,
  onWrite,
  explain,
  className,
}: AgentAskOptionsProps) {
  const counts = useAnswerClick(dialog);
  const choices = dialog.submit ? [...dialog.options, dialog.submit] : dialog.options;
  const primary = dialog.submit ?? dialog.options[0];
  return choices.map((option) =>
    option.input && onWrite ? (
      <AgentAskOwnAnswer
        key={`${dialog.question}\0${option.key}`}
        draftKey={askDraftKey(terminalId, dialog, option)}
        option={option}
        disabled={disabled}
        onSend={(text) => onWrite(option, text)}
      />
    ) : (
      <AgentAskOption
        key={option.key}
        option={option}
        disabled={disabled}
        explain={explain}
        onClick={(e) => counts(e, option) && onPick(option)}
        className={className(option === primary)}
      />
    ),
  );
}
