import { Play } from "lucide-react";
import { previewProjectSound } from "../projectNotifyActions";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { MenuCheck } from "./ui/MenuCheck";

interface ProjectSoundItemProps {
  sound: string | undefined;
  label: string;
  title?: string;
  // The project's sound now.
  current: string | undefined;
  onPick: (sound: string | undefined) => void;
}

/** One sound in a project's menu, with a button that plays it. */
export function ProjectSoundItem({ sound, label, title, current, onPick }: ProjectSoundItemProps) {
  const on = current === sound;
  return (
    <ContextMenuItem
      label={label}
      title={title}
      checked={on}
      trailing={<MenuCheck on={on} />}
      trailingAction={{ label: `Play ${label}`, icon: <Play size={11} strokeWidth={2} />, onClick: () => previewProjectSound(sound) }}
      onClick={() => onPick(sound)}
    />
  );
}
