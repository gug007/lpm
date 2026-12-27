import { AlarmClock, ArrowUp } from "lucide-react";
import { enterHint } from "../shortcutHints";
import { ContextMenuItem } from "./ui/ContextMenuItem";

interface ScheduledEditMenuItemsProps {
  onSendNow: () => void;
  onNewTime: () => void;
  onPicked: () => void;
}

// Beside Save, while the input changes a prompt that stays on the schedule.
export function ScheduledEditMenuItems({ onSendNow, onNewTime, onPicked }: ScheduledEditMenuItemsProps) {
  const pick = (run: () => void) => () => {
    onPicked();
    run();
  };
  return (
    <>
      <ContextMenuItem
        label="Send now"
        description="Saves it, then sends it without waiting for its time"
        icon={<ArrowUp size={13} strokeWidth={1.5} />}
        onClick={pick(onSendNow)}
      />
      <ContextMenuItem
        label="Change its time"
        description="Pick a moment on a timeline, today or later"
        icon={<AlarmClock size={13} strokeWidth={1.5} />}
        shortcut={enterHint({ alt: true })}
        onClick={pick(onNewTime)}
      />
    </>
  );
}
