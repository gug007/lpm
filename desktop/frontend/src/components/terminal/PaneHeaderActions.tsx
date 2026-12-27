import { useState } from "react";
import type { PaneActionId } from "../../paneActions";
import type { SplitDirection } from "../../paneTree";
import type { usePaneToolbar } from "../../hooks/usePaneToolbar";
import { chordLabel } from "../../keys";
import { CountBadge } from "../ui/CountBadge";
import { Tooltip } from "../ui/Tooltip";
import { IconBtn } from "./IconBtn";
import { SplitDownIcon, SplitRightIcon } from "./icons";
import type { PaneLayoutsProps } from "./LayoutMenuItems";
import { LayoutNameModal, type LayoutNaming } from "./LayoutNameModal";
import { PaneFoldedItems } from "./PaneFoldedItems";
import { PaneLayoutsButton } from "./PaneLayoutsButton";
import { PaneMenuButton } from "./PaneMenuButton";
import { PaneToolbar } from "./PaneToolbar";
import type { UtilityTabKind } from "./utilityTabToggle";

const SPLITS = [
  { direction: "row", label: "Split right", icon: <SplitRightIcon />, chord: chordLabel({ key: "d", meta: true }) },
  { direction: "col", label: "Split down", icon: <SplitDownIcon />, chord: chordLabel({ key: "d", meta: true, shift: true }) },
] as const;

// How many buttons fold into the menu: the splits, Layouts and the toolbar's own.
export const foldingButtons = (toolbar: readonly PaneActionId[]) => SPLITS.length + 1 + toolbar.length;

interface PaneHeaderActionsProps {
  // No room for the buttons beside the tabs, so all but the menu go into it.
  folded: boolean;
  actions: ReturnType<typeof usePaneToolbar>;
  activeTab: UtilityTabKind | null;
  pullsToReview: number;
  onRun: (id: PaneActionId, fromToolbar: boolean) => void;
  onSplit: (direction: SplitDirection) => void;
  layouts: PaneLayoutsProps;
}

export function PaneHeaderActions({
  folded,
  actions,
  activeTab,
  pullsToReview,
  onRun,
  onSplit,
  layouts,
}: PaneHeaderActionsProps) {
  const [naming, setNaming] = useState<LayoutNaming | null>(null);
  return (
    <>
      {(folded || actions.menu.length > 0) && (
        <PaneMenuButton
          actions={actions.menu}
          folded={folded ? actions.toolbar : undefined}
          lead={
            folded
              ? (close) => (
                  <PaneFoldedItems splits={SPLITS} layouts={layouts} onSplit={onSplit} onName={setNaming} onClose={close} />
                )
              : undefined
          }
          badges={{ pulls: <CountBadge count={pullsToReview} label="waiting for your review" /> }}
          isDefault={actions.isDefault}
          onRun={(id) => onRun(id, false)}
          onMove={actions.move}
          onReset={actions.reset}
        />
      )}
      {!folded && (
        <>
          {SPLITS.map(({ direction, label, icon, chord }) => (
            <Tooltip
              key={direction}
              content={
                <>
                  {label} <span className="ml-1 opacity-70">{chord}</span>
                </>
              }
              side="bottom"
              align="end"
            >
              <IconBtn onClick={() => onSplit(direction)} ariaLabel={label}>
                {icon}
              </IconBtn>
            </Tooltip>
          ))}
          <PaneLayoutsButton {...layouts} onName={setNaming} />
          <PaneToolbar
            actions={actions.toolbar}
            activeTab={activeTab}
            isDefault={actions.isDefault}
            onRun={(id) => onRun(id, true)}
            onMove={(id) => actions.move(id, false)}
            onReset={actions.reset}
          />
        </>
      )}
      <LayoutNameModal
        projectName={layouts.projectName}
        naming={naming}
        capture={layouts.capture}
        onClose={() => setNaming(null)}
      />
    </>
  );
}
