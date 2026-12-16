import { useAgentDialog } from "../agentDialogScreen";
import { useAgentAnswer } from "../hooks/useAgentAnswer";
import { SidebarAgentAskCard } from "./SidebarAgentAskCard";

interface SidebarAgentAskProps {
  terminalId: string;
  lead: string;
  onOpen: () => void;
}

/** Under a task waiting on the user: what its agent asks, read off its
 *  terminal, with the agent's own choices to answer from here — in a pick-many
 *  question, boxes to tick and the Submit that moves on. */
export function SidebarAgentAsk({ terminalId, lead, onOpen }: SidebarAgentAskProps) {
  const dialog = useAgentDialog(terminalId);
  const { answer, waiting, stuck } = useAgentAnswer(terminalId, dialog, onOpen);

  if (!dialog || dialog.mcpForm) return null;
  return (
    <SidebarAgentAskCard
      dialog={dialog}
      lead={lead}
      waiting={waiting}
      stuck={stuck}
      onPick={(option) => void answer(option)}
      onOpen={onOpen}
    />
  );
}
