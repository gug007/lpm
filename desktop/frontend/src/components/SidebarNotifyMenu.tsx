import type { SyntheticEvent } from "react";
import { BellRing, CalendarClock } from "lucide-react";
import { createPortal } from "react-dom";
import { isMuted, notifyMarkText, type ProjectNotify } from "../projectNotify";
import { setProjectNotify, unmuteProject, type NotifyTarget } from "../projectNotifyActions";
import { useMuteDialog } from "../store/muteDialog";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuShell } from "./ui/ContextMenuShell";

interface SidebarNotifyMenuProps {
  anchor: HTMLElement;
  target: NotifyTarget;
  label: string;
  policy: ProjectNotify;
  now: number;
  onClose: () => void;
}

const ICON = { size: 13, strokeWidth: 1.75 } as const;

// Portaled, but React still bubbles its events to the row it belongs to.
const stop = (e: SyntheticEvent) => e.stopPropagation();

/** What the bell beside a project's name opens: why it's there, and the way
 *  back to hearing from the project. */
export function SidebarNotifyMenu({ anchor, target, label, policy, now, onClose }: SidebarNotifyMenuProps) {
  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return createPortal(
    <div onClick={stop} onDoubleClick={stop} onPointerDown={stop} onContextMenu={stop}>
      <ContextMenuShell anchor={anchor} minWidth={210} onClose={onClose}>
        <p className="px-3 py-1.5 text-[11px] text-[var(--text-muted)]">{notifyMarkText(policy, now)}</p>
        {isMuted(policy, now) ? (
          <>
            <ContextMenuItem label="Unmute" icon={<BellRing {...ICON} />} onClick={then(() => unmuteProject(target))} />
            <ContextMenuItem
              label="Mute for longer…"
              icon={<CalendarClock {...ICON} />}
              onClick={then(() => useMuteDialog.getState().open({ ...target, label }))}
            />
          </>
        ) : (
          <ContextMenuItem
            label="Turn notifications back on"
            icon={<BellRing {...ICON} />}
            onClick={then(() => setProjectNotify(target, { level: "all", mutedUntil: undefined }))}
          />
        )}
      </ContextMenuShell>
    </div>,
    document.body,
  );
}
