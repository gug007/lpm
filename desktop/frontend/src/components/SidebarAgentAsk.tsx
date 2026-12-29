import { useAgentDialog } from "../agentDialogScreen";
import { useAgentAnswer } from "../hooks/useAgentAnswer";
import type { SidebarAgentRow } from "../sidebarAgents";
import { SidebarAgentAskCard } from "./SidebarAgentAskCard";

interface SidebarAgentAskProps {
  projectName: string;
  agent: Pick<SidebarAgentRow, "key" | "title" | "since">;
  terminalId: string;
  lead: string;
  onOpen: () => void;
}

/** Under a task waiting on the user: what its agent asks, read off its
 *  terminal, with the agent's own choices to answer from here — in a pick-many
 *  question, boxes to tick and the Submit that moves on. */
export function SidebarAgentAsk({ projectName, agent, terminalId, lead, onOpen }: SidebarAgentAskProps) {
  const dialog = useAgentDialog(terminalId);
  const { answer, write, goTo, waiting, stuck } = useAgentAnswer(terminalId, dialog, onOpen, agent.since);

  if (!dialog || dialog.mcpForm) return null;
  return (
    <SidebarAgentAskCard
      projectName={projectName}
      agent={{ ...agent, terminalId }}
      dialog={dialog}
      lead={lead}
      waiting={waiting}
      stuck={stuck}
      onPick={(option) => void answer(option)}
      onWrite={(option, text) => void write(option, text)}
      onTab={(to) => void goTo(to)}
      onOpen={onOpen}
    />
  );
}
