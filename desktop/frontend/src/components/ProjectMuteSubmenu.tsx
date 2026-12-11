import { BellOff, BellRing, CalendarClock, Sun, Timer } from "lucide-react";
import { isMuted, mutePresets, type ProjectNotify } from "../projectNotify";
import { muteProject, unmuteProject, type NotifyTarget } from "../projectNotifyActions";
import { whenInSentence } from "../sendLater/time";
import { useMuteDialog } from "../store/muteDialog";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";

interface ProjectMuteSubmenuProps {
  target: NotifyTarget;
  label: string;
  policy: ProjectNotify;
  now: number;
  onClose: () => void;
}

const ICON = { size: 13, strokeWidth: 1.75 } as const;

/** "Mute ▸": quiet the project for a while, then it's back to its level by
 *  itself. Muted, it says until when and offers Unmute first. */
export function ProjectMuteSubmenu({ target, label, policy, now, onClose }: ProjectMuteSubmenuProps) {
  const muted = isMuted(policy, now);
  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <ContextMenuSubmenu
      label={muted ? `Muted until ${whenInSentence(policy.mutedUntil!, now)}` : "Mute"}
      icon={<BellOff {...ICON} />}
    >
      <div className="w-56">
        {muted && (
          <>
            <ContextMenuItem label="Unmute" icon={<BellRing {...ICON} />} onClick={then(() => unmuteProject(target))} />
            <ContextMenuSeparator />
          </>
        )}
        {mutePresets(now).map((preset) => (
          <ContextMenuItem
            key={preset.key}
            label={preset.label}
            icon={preset.key.endsWith("h") ? <Timer {...ICON} /> : <Sun {...ICON} />}
            onClick={then(() => muteProject(target, preset.until))}
          />
        ))}
        <ContextMenuSeparator />
        <ContextMenuItem
          label="Custom…"
          icon={<CalendarClock {...ICON} />}
          onClick={then(() => useMuteDialog.getState().open({ ...target, label }))}
        />
      </div>
    </ContextMenuSubmenu>
  );
}
