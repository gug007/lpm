import type { AgentDialog, AgentDialogOption } from "../agentDialog";
import { askDraftKey } from "../askDrafts";
import { askAnswers, listsOptions } from "../conversation/ask";
import { useAnswerClick } from "../hooks/useAnswerClick";
import { ConversationAskChat } from "./conversation/ConversationAskChat";
import { ConversationAskOption } from "./conversation/ConversationAskOption";
import { SidebarAskOwnAnswer } from "./SidebarAskOwnAnswer";

interface SidebarAskAnswersProps {
  terminalId: string;
  dialog: AgentDialog;
  disabled: boolean;
  onPick: (option: AgentDialogOption) => void;
  /** Sends words of one's own for a choice that takes them, which then shows as
   *  a field; without it, picking that choice goes to the agent to write there. */
  onWrite?: (option: AgentDialogOption, text: string) => void;
}

/** A sidebar question's answers, drawn as its chat's card draws them: short ones
 *  share a row, those that say what they mean go one under another, then a
 *  pick-many question's Submit, and the way to chat about it instead. */
export function SidebarAskAnswers({ terminalId, dialog, disabled, onPick, onWrite }: SidebarAskAnswersProps) {
  const counts = useAnswerClick(dialog);
  const listed = listsOptions(dialog);
  const { answers, chat } = askAnswers(dialog);
  const answer = (option: AgentDialogOption, inList: boolean) => (
    <ConversationAskOption
      key={option.key}
      option={option}
      listed={inList}
      compact
      disabled={disabled}
      onPick={(e) => counts(e, option) && onPick(option)}
    />
  );
  return (
    <div role="group" aria-label="Answers" className="flex flex-col gap-1.5">
      <div className={`flex gap-1.5 ${listed ? "flex-col" : "flex-wrap"}`}>
        {answers.map((option) =>
          option.input && onWrite ? (
            <SidebarAskOwnAnswer
              key={`${dialog.question}\0${option.key}`}
              draftKey={askDraftKey(terminalId, dialog, option)}
              option={option}
              disabled={disabled}
              onSend={(text) => onWrite(option, text)}
            />
          ) : (
            answer(option, listed)
          ),
        )}
      </div>
      {dialog.submit && answer(dialog.submit, false)}
      {chat && (
        <div className="-mb-1 flex">
          <ConversationAskChat option={chat} compact disabled={disabled} onPick={(e) => counts(e, chat) && onPick(chat)} />
        </div>
      )}
    </div>
  );
}
