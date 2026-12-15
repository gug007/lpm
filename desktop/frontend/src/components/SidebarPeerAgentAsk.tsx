import { usePeerAgentAsk } from "../hooks/usePeerAgentAsk";
import { SidebarAgentAskCard } from "./SidebarAgentAskCard";

interface SidebarPeerAgentAskProps {
  projectName: string;
  terminalId: string;
  since: number | null;
  lead: string;
  onOpen: () => void;
}

/** Under a paired computer's task waiting on the user: what its agent asks,
 *  read off its screen on that computer, answered there from here. */
export function SidebarPeerAgentAsk({ projectName, terminalId, since, lead, onOpen }: SidebarPeerAgentAskProps) {
  const { dialog, answer, waiting, stuck } = usePeerAgentAsk(projectName, terminalId, since, onOpen);
  if (!dialog) return null;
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
