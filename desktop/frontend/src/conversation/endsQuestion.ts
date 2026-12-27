import type { AgentDialog, AgentDialogOption } from "../agentDialog";

/** Whether answering `option` of `dialog` ends the question: a ticked box
 *  doesn't, and a form's answers move on to its next question, until Submit's.
 *  "Chat about this" ends it whole. */
export const endsQuestion = (dialog: AgentDialog, option: AgentDialogOption) =>
  !!option.chat || (option.checked === undefined && (!dialog.tabs || dialog.tabs[dialog.tabs.length - 1].current));
