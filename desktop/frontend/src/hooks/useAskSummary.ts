import { useMemo } from "react";
import type { AgentDialog } from "../agentDialog";
import { askSummary, type AskSummary } from "../askSummary";

/** `askSummary`, kept for as long as what it reads says the same: a dialog is a new
 *  object each time its highlight moves or its screen is read again, and new rows
 *  would have an edit coloured again. */
export function useAskSummary(agent: string, dialog: AgentDialog): AskSummary {
  const said = JSON.stringify([dialog.question, dialog.details, dialog.more, dialog.remarks]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => askSummary(agent, dialog), [agent, said]);
}
