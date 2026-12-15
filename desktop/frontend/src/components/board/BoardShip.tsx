import { useEffect, useState } from "react";
import { canOpenPr } from "../../boardLanes";
import { aiRunPick, useAIPicker } from "../../hooks/useAIPicker";
import { checkRowStats } from "../../hooks/useRowStatsPoller";
import { useRowFetchLayout } from "../../hooks/useSidebarRowLayout";
import { useOriginStatus } from "../../store/originStatus";
import type { ProjectInfo } from "../../types";
import { AutoPRModal } from "../AutoPRModal";
import { CommitModal } from "../CommitModal";

interface BoardShipProps {
  project: ProjectInfo;
  /** Its card was dropped on To ship. Until then this only looks up which
   *  agents can write the messages. */
  open: boolean;
  onClose: () => void;
}

/** Ships a card dropped on To ship, as the footer's Auto Create PR does: its
 *  changes committed and pushed and a pull request opened, every message
 *  written by AI. With no agent to write them, or nowhere to open a pull
 *  request, it only commits. */
export function BoardShip({ project, open, onClose }: BoardShipProps) {
  const ai = useAIPicker(true, project.name);
  const opensPr = useOriginStatus((s) => canOpenPr(s.entries[project.root]?.status));
  const sinceBranch = useRowFetchLayout().changesSince === "branch";
  const byHand = !opensPr || (Object.keys(ai.aiCLIs).length > 0 && !ai.anyAvailable);
  // Settled as it opens: a lookup that lands later doesn't swap the dialog.
  const [way, setWay] = useState<"pr" | "commit" | null>(null);
  useEffect(() => {
    setWay(open ? (byHand ? "commit" : "pr") : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const recount = () => void checkRowStats(project.root, sinceBranch);
  return (
    <>
      <AutoPRModal
        open={way === "pr"}
        projectName={project.name}
        projectPath={project.root}
        ai={aiRunPick(ai)}
        onClose={onClose}
        onChanged={recount}
      />
      <CommitModal
        open={way === "commit"}
        projectName={project.name}
        projectPath={project.root}
        onClose={onClose}
        onCommitted={recount}
      />
    </>
  );
}
