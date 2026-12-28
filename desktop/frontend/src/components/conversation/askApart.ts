import type { ReactNode } from "react";
import type { AgentDialog, AgentDialogOption } from "../../agentDialog";

/** A question card shown away from its agent's chat, over another tab: its
 *  answers are all written in the card, Esc closes it rather than the question,
 *  and it's done once the question is answered. */
export interface AskApart {
  /** The question as the card it was opened from shows it. */
  seen: AgentDialog;
  /** At the header's end, in place of "Answer in terminal". */
  actions: ReactNode;
  /** An answer ended the question; one that only makes room to type says so. */
  onAnswered: (option: AgentDialogOption) => void;
  onClose: () => void;
}
