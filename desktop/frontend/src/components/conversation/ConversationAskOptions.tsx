import type { MouseEvent } from "react";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";
import { listsOptions } from "../../conversation/ask";
import { PINNED } from "./askPinned";
import { ConversationAskOption } from "./ConversationAskOption";
import { ConversationAskPreview } from "./ConversationAskPreview";

interface ConversationAskOptionsProps {
  dialog: AgentDialog;
  /** The option being answered in the message box, by its key. */
  inBox?: string | null;
  onPick: (e: MouseEvent, option: AgentDialogOption) => void;
}

/** A question's choices, beside its preview when it has one. */
export function ConversationAskOptions({ dialog, inBox, onPick }: ConversationAskOptionsProps) {
  const listed = listsOptions(dialog);
  const options = (
    <div className={listed ? "flex min-w-0 flex-1 flex-col gap-1.5" : `flex flex-wrap gap-1.5 ${PINNED}`}>
      {dialog.options.map((option) => (
        <ConversationAskOption
          key={option.key}
          option={inBox && option.checked === undefined ? { ...option, selected: option.key === inBox } : option}
          listed={listed}
          onPick={(e) => onPick(e, option)}
        />
      ))}
    </div>
  );
  if (!dialog.preview) return options;
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex min-w-[180px] flex-1">{options}</div>
      <ConversationAskPreview rows={dialog.preview} />
    </div>
  );
}
