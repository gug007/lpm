import type { MouseEvent } from "react";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";
import { askAnswers, listsOptions } from "../../conversation/ask";
import { PINNED } from "./askPinned";
import { ConversationAskOption } from "./ConversationAskOption";
import { ConversationAskPen } from "./ConversationAskPen";
import { ConversationAskPreview } from "./ConversationAskPreview";

interface ConversationAskOptionsProps {
  dialog: AgentDialog;
  /** The option being answered in the message box, by its key. */
  inBox?: string | null;
  /** The answers that also go with words for the agent, as the box for them. */
  notes?: AgentDialogOption[];
  /** The one being written, wherever that is, by its key. */
  writing?: string | null;
  onPick: (e: MouseEvent, option: AgentDialogOption) => void;
  onNote?: (box: AgentDialogOption) => void;
}

/** A question's answers, beside its preview when it has one; "Chat about this",
 *  which answers nothing, goes under the card's last line instead. */
export function ConversationAskOptions({ dialog, inBox, notes, writing, onPick, onNote }: ConversationAskOptionsProps) {
  const listed = listsOptions(dialog);
  const answer = (shown: AgentDialogOption) => {
    const option = inBox && shown.checked === undefined ? { ...shown, selected: shown.key === inBox } : shown;
    const box = onNote && notes?.find((note) => note.key === option.key);
    const button = (
      <ConversationAskOption
        key={option.key}
        option={option}
        listed={listed}
        joined={!!box}
        onPick={(e) => onPick(e, shown)}
      />
    );
    if (!box) return button;
    return (
      <div key={option.key} className="flex max-w-full">
        {button}
        <ConversationAskPen
          box={box}
          on={!listed && option.selected}
          writing={writing === option.key}
          onPick={() => onNote(box)}
        />
      </div>
    );
  };
  const options = (
    <div className={listed ? "flex min-w-0 flex-1 flex-col gap-1.5" : `flex flex-wrap gap-1.5 ${PINNED}`}>
      {askAnswers(dialog).answers.map(answer)}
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
