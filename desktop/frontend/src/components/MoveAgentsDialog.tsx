import { useMemo } from "react";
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
  onMove: () => void;
}

// "Move agents" stops every agent it takes, so it says which ones first. The
// list keeps up while it is open: the button only counts what still goes.
export function MoveAgentsDialog({ slug, alias, listed, onCancel, onMove }: MoveAgentsDialogProps) {
  const projects = useAppStore((s) => s.projects);
  const { state, loaded } = usePeerState();
  const agents = useMemo(() => {
    if (!loaded) return listed;
    const peer = state.peers.find((p) => p.slug === slug);
    return stillPlanned(listed, planMoves(projects, peer, alias, knownTabTitles));
  }, [listed, projects, state.peers, loaded, slug, alias]);
  const going = agents.filter((agent) => !agent.stays).length;

  return (
    <ConfirmDialog
      open
      widthClassName="w-[400px] max-w-[calc(100vw-32px)]"
      title={going > 0 ? `Move ${plural(going, "agent")} to ${alias}?` : `No agents can move to ${alias} now`}
      confirmLabel={going > 0 ? `Move ${plural(going, "agent")}` : "Move agents"}
      confirmDisabled={going === 0}
      body={
        <>
          {going > 0 && (
            <p>
              {going === 1
                ? "It stops here, takes its uncommitted work along and carries on there. Its tab here closes."
                : "Each one stops here, takes its uncommitted work along and carries on there. Its tab here closes."}
            </p>
          )}
          <MoveAgentsList agents={agents} />
        </>
      }
      onCancel={onCancel}
      onConfirm={onMove}
    />
  );
}
