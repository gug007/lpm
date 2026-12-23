import type { RefObject } from "react";
import { closeIdleAgentTabs, closeListedAgent } from "../agentTabClose";
import { closableIdle, openAgentLines } from "../openAgentLines";
import type { OpenAgent } from "../openAgents";
import { plural } from "../projectArchive";
import type { SidebarAgentRow } from "../sidebarAgents";
import { SidebarAgentsCardLine } from "./SidebarAgentsCardLine";
import { SidebarRowCard } from "./SidebarRowCard";
import { BTN_SECONDARY_SM } from "./ui/buttons";

interface SidebarAgentsCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  project: string;
  projectLabel: string;
  agents: OpenAgent[];
  rows: SidebarAgentRow[];
  known: boolean;
  onOpen: (terminalId: string) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
}

// The card beside a project's open agents count: each agent with what it is
// doing, to open or close, and one button that closes the idle ones.
export function SidebarAgentsCard(props: SidebarAgentsCardProps) {
  const { project, projectLabel, agents, rows, known, onOpen, onClose } = props;
  const lines = openAgentLines(agents, rows);
  const idle = known ? closableIdle(lines) : [];
  return (
    <SidebarRowCard
      anchorRef={props.anchorRef}
      measureKey={`${lines.length}:${idle.length > 0}`}
      ariaLabel={`${projectLabel} open agents`}
      projectLabel={projectLabel}
      meta={<span className="shrink-0 text-[11px] text-[var(--text-muted)]">{plural(lines.length, "open agent")}</span>}
      onPointerEnter={props.onPointerEnter}
      onPointerLeave={props.onPointerLeave}
      onClose={onClose}
    >
      <div className="max-h-[288px] overflow-y-auto">
        {lines.map((line) => (
          <SidebarAgentsCardLine
            key={line.terminalId}
            line={line}
            known={known}
            onOpen={() => {
              onClose();
              onOpen(line.terminalId);
            }}
            onCloseTab={() => closeListedAgent(project, line)}
          />
        ))}
      </div>
      {idle.length > 0 && (
        <div className="px-3 pt-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              closeIdleAgentTabs(project, idle);
            }}
            className={`${BTN_SECONDARY_SM} w-full`}
          >
            {idle.length === 1 ? "Close idle agent" : `Close ${idle.length} idle agents`}
          </button>
        </div>
      )}
    </SidebarRowCard>
  );
}
