import { useMemo, useState } from "react";
import { planMoves, stillPlanned, type PlannedMove } from "../agentMovePlan";
import { usePeerState } from "../peer/usePeerState";
import { plural } from "../projectArchive";
import { useAppStore } from "../store/app";
import { knownTabTitles } from "../store/terminalTitles";
import { MoveAgentsList } from "./MoveAgentsList";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface MoveAgentsDialogProps {
  slug: string;
  alias: string;
  // What could go and what stays, as it was when the question was asked.
  listed: PlannedMove[];
  onCancel: () => void;
  onMove: (chosen: PlannedMove[]) => void;
}

// "Move agents" stops every agent it takes, so it says which ones first. The
// list keeps up while it is open: the button only counts what still goes, less
// the ones unticked to stay.
export function MoveAgentsDialog({ slug, alias, listed, onCancel, onMove }: MoveAgentsDialogProps) {
  const projects = useAppStore((s) => s.projects);
  const { state, loaded } = usePeerState();
  const agents = useMemo(() => {
    if (!loaded) return listed;
    const peer = state.peers.find((p) => p.slug === slug);
    return stillPlanned(listed, planMoves(projects, peer, alias, knownTabTitles));
  }, [listed, projects, state.peers, loaded, slug, alias]);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const movable = agents.filter((agent) => !agent.stays);
  const going = movable.filter((agent) => !kept.has(agent.terminalId)).length;
  const keep = (terminalId: string, stays: boolean) =>
    setKept((prev) => {
      const next = new Set(prev);
      if (stays) next.add(terminalId);
      else next.delete(terminalId);
      return next;
    });

  return (
    <ConfirmDialog
      open
      widthClassName="w-[400px] max-w-[calc(100vw-32px)]"
      title={
        going > 0
          ? `Move ${plural(going, "agent")} to ${alias}?`
          : movable.length > 0
            ? `Move agents to ${alias}?`
            : `No agents can move to ${alias} now`
      }
      confirmLabel={going > 0 ? `Move ${plural(going, "agent")}` : "Move agents"}
      confirmDisabled={going === 0}
      body={
        <>
          {movable.length > 0 && (
            <p>
              {going === 0
                ? "Tick the agents that should carry on there. The others keep running here."
                : going === 1
                ? "It stops here, takes its uncommitted work along and carries on there. Its tab here closes."
                : "Each one stops here, takes its uncommitted work along and carries on there. Its tab here closes."}
            </p>
          )}
          <MoveAgentsList agents={agents} kept={kept} onKeep={keep} />
        </>
      }
      onCancel={onCancel}
      onConfirm={() => onMove(listed.filter((agent) => !kept.has(agent.terminalId)))}
    />
  );
}
