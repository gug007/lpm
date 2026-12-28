import { sameDialog, type AgentDialog, type AgentDialogOption } from "./agentDialog";

const unticked = (dialog: AgentDialog): AgentDialog => ({
  ...dialog,
  options: dialog.options.map((option) => (option.checked === undefined ? option : { ...option, checked: false })),
  tabs: dialog.tabs?.map((tab) => ({ ...tab, done: false })),
});

/** Whether an answer given to `shown` still goes to `now`, where boxes other than
 *  `option`'s may have been ticked since, and a form's other questions answered:
 *  ticks made one after another land before the card has read the one before. */
export function stillAnswers(now: AgentDialog, shown: AgentDialog, option?: AgentDialogOption): boolean {
  if (option?.checked !== undefined && now.options.find((o) => o.key === option.key)?.checked !== option.checked) {
    return false;
  }
  return sameDialog(unticked(now), unticked(shown));
}
