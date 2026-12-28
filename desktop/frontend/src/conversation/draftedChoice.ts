import { ANSWER_TOO_LONG, tooLong } from "../answerLength";
import { SUBMIT_KEY, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { writeAgentDialog } from "../agentDialogScreen";
import { askDraft, askDraftKey, draftedChoice, keepAskDraft } from "../askDrafts";
import { toast } from "../notifications/toast";

/** Adds what's typed for a pick-many question's own choice, and not added yet, when
 *  `option` sends its answers. "changed" when the question no longer takes it, and
 *  "long" when the words are too many to send: they stay where they are typed. */
export async function addDraftedChoice(
  terminalId: string,
  dialog: AgentDialog,
  option: AgentDialogOption,
): Promise<"sent" | "changed" | "long"> {
  const own = option.key === SUBMIT_KEY ? draftedChoice(terminalId, dialog) : undefined;
  if (own?.checked === undefined) return "sent";
  const key = askDraftKey(terminalId, dialog, own);
  const text = askDraft(key)?.trim();
  if (text && tooLong(text)) {
    toast.error(ANSWER_TOO_LONG);
    return "long";
  }
  if (text && text !== own.text && (await writeAgentDialog(terminalId, dialog, own, text)) === "changed") return "changed";
  keepAskDraft(key, "");
  return "sent";
}
