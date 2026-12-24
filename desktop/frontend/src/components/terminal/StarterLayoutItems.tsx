import { useStarterAgent } from "../../hooks/useStarterAgent";
import type { SavedLayoutNode } from "../../savedLayouts";
import { hasAgentOpen, starterLayouts } from "../../starterLayouts";
import type { ActionInfo } from "../../types";
import { StarterLayoutTile } from "./StarterLayoutTile";

interface StarterLayoutItemsProps {
  projectName: string;
  actions: ActionInfo[];
  services: string[];
  /** The panes on screen. */
  current: SavedLayoutNode | null;
  onOpen: (root: SavedLayoutNode) => void;
}

export function StarterLayoutItems({ projectName, actions, services, current, onOpen }: StarterLayoutItemsProps) {
  const agent = useStarterAgent(projectName, actions);
  if (agent === undefined) return null;
  const starters = starterLayouts({ agent, agentOpen: hasAgentOpen(current, actions), services });
  return (
    <>
      <div className="px-3 pb-1 pt-1.5 text-[11px] font-medium text-[var(--text-muted)]">Start from</div>
      <div className="flex gap-1 px-2 pb-1">
        {starters.map((layout) => (
          <StarterLayoutTile key={layout.id} layout={layout} onOpen={() => onOpen(layout.root)} />
        ))}
      </div>
    </>
  );
}
