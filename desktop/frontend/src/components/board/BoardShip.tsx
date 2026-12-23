import { useEffect, useState } from "react";
import { canOpenPr } from "../../boardLanes";
import { forgeWords, useGitHost } from "../../gitForge";
import { aiRunPick, useAIPicker } from "../../hooks/useAIPicker";
import { checkRowStats } from "../../hooks/useRowStatsPoller";
import { useRowFetchLayout } from "../../hooks/useSidebarRowLayout";
import { armShip, type ShipPlan } from "../../shipArm";
import { prFromCreatedUrl } from "../../store/branchPr";
import { useOriginStatus } from "../../store/originStatus";
import type { ProjectInfo } from "../../types";
import { AutoPRModal } from "../AutoPRModal";
import { CommitModal } from "../CommitModal";
import { BoardShipDialog } from "./BoardShipDialog";

interface BoardShipProps {
  project: ProjectInfo;
  projectLabel: string;
  /** Its card was dropped on To ship. Until then this only looks up which
   *  agents can write the messages. */
  open: boolean;
  onClose: () => void;
}

/** Ships a card dropped on To ship, as the footer's Auto Create PR does: its
 *  changes committed and pushed and a pull request opened, every message
 *  written by AI. It asks first, as a card can be let go there by mistake, and
 *  offers to see it through to merged: an agent on failing checks, and the merge
 *  once they pass. With no agent to write the messages, or nowhere to open a pull request, it only
 *  commits, in the dialog that has its own button for it. */
export function BoardShip({ project, projectLabel, open, onClose }: BoardShipProps) {
  const ai = useAIPicker(true, project.name);
  const opensPr = useOriginStatus((s) => canOpenPr(s.entries[project.root]?.status));
  const sinceBranch = useRowFetchLayout().changesSince === "branch";
  const byHand = !opensPr || (Object.keys(ai.aiCLIs).length > 0 && !ai.anyAvailable);
  // Settled as it opens: a lookup that lands later doesn't swap the dialog.
  const [way, setWay] = useState<"pr" | "commit" | null>(null);
  const [plan, setPlan] = useState<ShipPlan | null>(null);
  const words = forgeWords(useGitHost(project.root, open)?.kind);
  useEffect(() => {
    setWay(open ? (byHand ? "commit" : "pr") : null);
    setPlan(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const recount = () => void checkRowStats(project.root, sinceBranch);
  return (
    <>
      <BoardShipDialog
        open={way === "pr" && !plan}
        projectName={project.name}
        projectLabel={projectLabel}
        words={words}
        installed={ai.aiCLIs}
        onCancel={onClose}
        onConfirm={setPlan}
      />
      <AutoPRModal
        open={way === "pr" && plan !== null}
        projectName={project.name}
        projectPath={project.root}
        ai={aiRunPick(ai)}
        onClose={onClose}
        onChanged={recount}
        onOpened={({ url, title }) => {
          const pr = prFromCreatedUrl(url, title);
          if (pr && plan) void armShip(project, pr, plan);
        }}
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
