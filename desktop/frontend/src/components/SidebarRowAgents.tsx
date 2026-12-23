import { useRef } from "react";
import { Bot } from "lucide-react";
import { useHoverPopup } from "../hooks/useHoverPopup";
import type { OpenAgent } from "../openAgents";
import { plural } from "../projectArchive";
import type { SidebarAgentRow } from "../sidebarAgents";
import { SidebarAgentsCard } from "./SidebarAgentsCard";
import { SidebarRowCountButton } from "./SidebarRowCountButton";

interface SidebarRowAgentsProps {
  project: string;
  label: string;
  agents: OpenAgent[];
  /** The rows the sidebar lists for the project, which say what each does. */
  rows: SidebarAgentRow[];
  /** Whether what the agents are doing is known at all. */
  known: boolean;
  onOpen: (project: string, agent: Pick<SidebarAgentRow, "terminalId">) => void;
}

// How many agents run in a project's tabs, idle ones included, on its sidebar
// row: listed on hover or a click, to open or close.
export function SidebarRowAgents({ project, label, agents, rows, known, onOpen }: SidebarRowAgentsProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const popup = useHoverPopup(ref);
  return (
    <>
      <SidebarRowCountButton
        ref={ref}
        popup={popup}
        Icon={Bot}
        iconSize={11}
        count={agents.length}
        ariaLabel={`${plural(agents.length, "open agent")} in ${label}`}
        onClick={popup.show}
      />
      {popup.open && (
        <SidebarAgentsCard
          anchorRef={ref}
          project={project}
          projectLabel={label}
          agents={agents}
          rows={rows}
          known={known}
          onOpen={(terminalId) => onOpen(project, { terminalId })}
          onPointerEnter={popup.panel.onPointerEnter}
          onPointerLeave={popup.panel.onPointerLeave}
          onClose={popup.hide}
        />
      )}
    </>
  );
}
