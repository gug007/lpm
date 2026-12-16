import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";
import { useWorkSharing } from "../hooks/useWorkSharing";
import { useOverlay } from "../store/overlay";
import { sharingLabel, sharingOn } from "../workSharing";
import { ComputersIcon } from "./ComputersIcon";
import { FOOTER_PILL_CLASS } from "./footerPill";
import { ChevronDownIcon } from "./icons";
import { WorkSharingMenu } from "./WorkSharingMenu";

const MENU_WIDTH = 372;

// The footer's button for which computers take the project's heavy work, there
// only once a connected one lets agents here run commands on it.
export function WorkSharingButton({ projectName, active }: { projectName: string; active: boolean }) {
  const { computers, setOn } = useWorkSharing(projectName, active);
  const [open, setOpen] = useState(false);
  const menu = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    onClose: () => setOpen(false),
    width: MENU_WIDTH,
    side: "above",
    flip: true,
  });
  useOverlay(open);

  // On <body>, the menu would outlive a pane hidden by switching project.
  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);

  useDismissOnEscape(open, () => setOpen(false));

  if (computers.length === 0) return null;
  const on = sharingOn(computers);
  const busy = computers.some((c) => c.running.length > 0);

  return (
    <div ref={menu.triggerRef}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Computers that run this project's heavy work"
        className={`${FOOTER_PILL_CLASS} rounded-md ${
          on.length > 1 ? "!border-[color-mix(in_srgb,var(--accent-green)_45%,transparent)]" : ""
        }`}
      >
        <span className={busy ? "text-[var(--accent-blue-text)]" : undefined}>
          <ComputersIcon />
        </span>
        <span className="max-w-[160px] truncate">{sharingLabel(computers)}</span>
        <ChevronDownIcon />
      </button>
      {open &&
        menu.style &&
        createPortal(
          <div ref={menu.panelRef} style={menu.style} className="z-50">
            <WorkSharingMenu computers={computers} onChange={setOn} />
          </div>,
          document.body,
        )}
    </div>
  );
}
