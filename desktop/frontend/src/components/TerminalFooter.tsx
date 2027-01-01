import { useRef, useState, type MouseEvent } from "react";
import { useGitStatus } from "../hooks/useGitStatus";
import { useBranchPullRequest } from "../hooks/useBranchPullRequest";
import { FooterCompactContext, useIsCompactFooter } from "../hooks/useFooterCompact";
import { BranchCiPill } from "./BranchCiPill";
import { BranchCreatePr } from "./BranchCreatePr";
import { BranchPrLink } from "./BranchPrLink";
import { BranchSwitcher } from "./BranchSwitcher";
import { AppTip } from "./AppTip";
import { PRModal } from "./PRModal";
import { ReadAloudFooter } from "./ReadAloudFooter";
import { ReadAloudOffer } from "./ReadAloudOffer";
import { useFooterReadAloud } from "../store/readAloudDock";
import { useVoiceOfferPlace } from "../store/voiceOffer";
import { ComposerFooterToggle } from "./ComposerFooterToggle";
import { WorkSharingButton } from "./WorkSharingButton";
import { ActionsRow } from "./ActionsRow";
import { FOOTER_ROW_PX } from "./zoneGeometry";
import type { RowItem } from "../actionsLayoutModel";
import type { ActionInfo, ActionsLayout, ZoneInfo } from "../types";

interface TerminalFooterProps {
  projectName: string;
  projectPath: string;
  // Nothing can run: the project's folder is gone.
  off?: boolean;
  items: RowItem[];
  layout: ActionsLayout;
  onRunAction: (action: ActionInfo) => void;
  onActionContextMenu?: (e: MouseEvent, action: ActionInfo) => void;
  onZoneContextMenu?: (e: MouseEvent, zone: ZoneInfo) => void;
  onRowContextMenu?: (e: MouseEvent<HTMLDivElement>) => void;
  // Off screen (another project or detail view in front): the PR lookup pauses,
  // and the branch status recounts on coming back.
  active?: boolean;
}

export function TerminalFooter({
  projectName,
  projectPath,
  off,
  items,
  layout,
  onRunAction,
  onActionContextMenu,
  onZoneContextMenu,
  onRowContextMenu,
  active = true,
}: TerminalFooterProps) {
  const gitState = useGitStatus(projectPath, active);
  const isGitRepo = !!gitState.status?.isGitRepo;
  const branch = gitState.status?.detached ? "" : (gitState.status?.branch ?? "");
  const { pr: pullRequest, commit } = useBranchPullRequest(projectPath, branch, active && isGitRepo);
  // A zone can make the row taller than one button; everything then lines up
  // with the first row, the tip included.
  const alignTop = items.some((item) => item.kind === "zone");
  // A reading aloud no composer shows takes the tip's place.
  const reading = useFooterReadAloud();
  useVoiceOfferPlace(active);
  const rowRef = useRef<HTMLDivElement>(null);
  const compact = useIsCompactFooter(rowRef);
  const [creatingPr, setCreatingPr] = useState(false);

  return (
    <div
      ref={rowRef}
      data-toast-floor
      onContextMenu={onRowContextMenu}
      className={`composer-terminal-surface flex ${alignTop ? "items-start" : "items-center"} gap-2 bg-[var(--terminal-bg)] px-3 py-2`}
    >
      <ComposerFooterToggle projectName={projectName} />
      {reading === "offer" ? (
        <ReadAloudOffer compact />
      ) : reading ? (
        <ReadAloudFooter projectName={projectName} rowHeight={alignTop ? FOOTER_ROW_PX : undefined} />
      ) : (
        <AppTip rowHeight={alignTop ? FOOTER_ROW_PX : undefined} />
      )}
      <ActionsRow
        display="footer"
        items={items}
        layout={layout}
        projectName={projectName}
        off={off}
        className={`flex flex-wrap ${alignTop ? "items-start" : "items-center"} justify-end gap-1 ml-auto`}
        onRun={onRunAction}
        onContextMenu={onActionContextMenu}
        onZoneContextMenu={onZoneContextMenu}
      >
        <FooterCompactContext.Provider value={compact}>
          {isGitRepo && <WorkSharingButton projectName={projectName} active={active} />}
          {pullRequest && (
            <BranchPrLink
              pr={pullRequest}
              branch={branch}
              projectName={projectName}
              projectPath={projectPath}
              ahead={gitState.status?.ahead ?? 0}
              behind={gitState.status?.behind ?? 0}
              active={active}
            />
          )}
          {isGitRepo && (
            <BranchCreatePr
              projectPath={projectPath}
              status={gitState.status}
              active={active}
              onCreate={() => setCreatingPr(true)}
            />
          )}
          {isGitRepo && commit && (
            <BranchCiPill
              projectName={projectName}
              projectPath={projectPath}
              active={active}
              branch={branch}
              commit={commit}
              ahead={gitState.status?.ahead ?? 0}
            />
          )}
          {isGitRepo && (
            <BranchSwitcher
              projectName={projectName}
              projectPath={projectPath}
              gitState={gitState}
              pullRequest={pullRequest}
              active={active}
              onCreatePr={() => setCreatingPr(true)}
            />
          )}
          {isGitRepo && (
            <PRModal
              open={creatingPr}
              projectName={projectName}
              projectPath={projectPath}
              currentBranch={gitState.status?.branch ?? ""}
              onClose={() => setCreatingPr(false)}
              onCreated={gitState.refresh}
            />
          )}
        </FooterCompactContext.Provider>
      </ActionsRow>
    </div>
  );
}
