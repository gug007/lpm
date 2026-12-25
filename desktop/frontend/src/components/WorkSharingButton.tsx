import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAnchoredPanel } from "../hooks/useAnchoredPanel";
import { useFooterCompact } from "../hooks/useFooterCompact";
import { useWorkHistory } from "../hooks/useWorkHistory";
import { useWorkSharing } from "../hooks/useWorkSharing";
import { useOverlay } from "../store/overlay";
import { sharingLabel, sharingOn } from "../workSharing";
import { ComputersIcon } from "./ComputersIcon";
import { FOOTER_PILL_CLASS } from "./footerPill";
import { ChevronDownIcon } from "./icons";
import { WorkSharingPopup } from "./WorkSharingPopup";

const MENU_WIDTH = 372;

// The footer's button for which computers take the project's heavy work, there
// only once a connected one lets agents here run commands on it.
export function WorkSharingButton({ projectName, active }: { projectName: string; active: boolean }) {
  const controls = useWorkSharing(projectName, active);
  const { work, refresh } = controls;
  const { computers } = work;
  const [open, setOpen] = useState(false);
  const past = useWorkHistory(projectName, open, controls.work.finished);
  const menu = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    onClose: () => setOpen(false),
    width: MENU_WIDTH,
    side: "above",
    flip: true,
  });
  useOverlay(open);
  const compact = useFooterCompact();

  // On <body>, the menu would outlive a pane hidden by switching project.
  useEffect(() => {
    if (!active) setOpen(false);
  }, [active]);

  if (computers.length === 0) return null;
  const on = sharingOn(computers);
  const busy = computers.some((c) => c.running.length > 0);
  const label = sharingLabel(work);
  const about = "Computers that run this project's heavy work";

  return (
    <div ref={menu.triggerRef}>
      <button
        type="button"
        onClick={() => {
          // Whether it is on battery comes with no event of its own.
          if (!open) void refresh();
          setOpen(!open);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={compact ? `${about}: ${label}` : about}
        aria-label={compact ? label : undefined}
        className={`${FOOTER_PILL_CLASS} rounded-md ${
          on.length > 1 ? "!border-[color-mix(in_srgb,var(--accent-green)_45%,transparent)]" : ""
        }`}
      >
        <span className={busy ? "text-[var(--accent-blue-text)]" : undefined}>
          <ComputersIcon />
        </span>
        {!compact && <span className="max-w-[240px] truncate">{label}</span>}
        <ChevronDownIcon />
      </button>
      {open &&
        menu.style &&
        createPortal(
          <WorkSharingPopup
            projectName={projectName}
            controls={controls}
            past={past}
            style={menu.style}
            panelRef={menu.panelRef}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </div>
  );
}
