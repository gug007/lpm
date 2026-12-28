import { usePeerAgentAsk } from "../hooks/usePeerAgentAsk";
import type { SidebarAgentRow } from "../sidebarAgents";
import { SidebarAgentAskCard } from "./SidebarAgentAskCard";

interface SidebarPeerAgentAskProps {
  projectName: string;
  agent: Pick<SidebarAgentRow, "key" | "title" | "since">;
  terminalId: string;
  lead: string;
  onOpen: () => void;
}

/** Under a paired computer's task waiting on the user: what its agent asks,
 *  read off its screen on that computer, answered there from here. */
export function SidebarPeerAgentAsk({ projectName, agent, terminalId, lead, onOpen }: SidebarPeerAgentAskProps) {
  const { dialog, answer, write, goTo, waiting, stuck } = usePeerAgentAsk(projectName, terminalId, agent.since, onOpen);
  if (!dialog) return null;
  return (
    <SidebarAgentAskCard
      projectName={projectName}
      agent={{ ...agent, terminalId }}
      dialog={dialog}
      lead={lead}
      waiting={waiting}
      stuck={stuck}
      onPick={(option) => void answer(option)}
      onWrite={write && ((option, text) => void write(option, text))}
      onTab={goTo && ((to) => void goTo(to))}
      onOpen={onOpen}
    />
  );
}
