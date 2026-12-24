import { useRef, type MouseEvent } from "react";
import { toggles, type AgentDialog, type AgentDialogOption } from "../agentDialog";

/** Whether a click picks the answer it's on: a double click's second one doesn't,
 *  as by then the next question can be under the pointer, and would be answered
 *  unread. A box can be ticked and unticked as fast as one likes. */
export function useAnswerClick(dialog: AgentDialog | null): (e: MouseEvent, option: AgentDialogOption) => boolean {
  const first = useRef<string>(undefined);
  return (e, option) => {
    if (e.detail > 1) return toggles(option) && first.current === dialog?.question;
    first.current = dialog?.question;
    return true;
  };
}
