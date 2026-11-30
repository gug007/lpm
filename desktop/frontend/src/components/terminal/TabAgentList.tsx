import { agentName } from "../../agentHandoff";
import type { AICLI } from "../../types";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { AgentGlyph } from "./AgentGlyph";

interface TabAgentListProps {
  agents: AICLI[];
  // Put before each agent's name ("Continue in ").
  prefix?: string;
  onPick: (agent: AICLI) => void;
  onClose: () => void;
}

/** The agents a tab's conversation can continue in, one row each. */
export function TabAgentList({ agents, prefix = "", onPick, onClose }: TabAgentListProps) {
  return (
    <div className="min-w-44">
      {agents.map((agent) => (
        <ContextMenuItem
          key={agent}
          label={`${prefix}${agentName(agent)}`}
          icon={<AgentGlyph agent={agent} size={12} />}
          onClick={() => {
            onClose();
            onPick(agent);
          }}
        />
      ))}
    </div>
  );
}
