import { FolderOpen } from "lucide-react";
import { isRootedPath } from "../../path";
import { PROJECT_SOUND_SETS, SOUND_SET_LABEL, isCustomSound, projectSoundLabel, soundSetSpec } from "../../projectNotify";
import { pickProjectSoundFile, setProjectSound, type NotifyTarget } from "../../projectNotifyActions";
import { SettingsSelect } from "../SettingsSelect";
import { ICON_ACTION } from "../ui/buttons";
import { LOCAL_COMMANDS } from "./machineCommands";
import { useMachineList } from "./useMachineList";

interface ProjectSoundPickerProps {
  target: NotifyTarget;
  value: string | undefined;
  label: string;
}

// A project's own sound: Settings' (the default), one of lpm's sets, a system
// sound, or an audio file chosen with the folder button.
export function ProjectSoundPicker({ target, value, label }: ProjectSoundPickerProps) {
  const sounds = useMachineList(LOCAL_COMMANDS.listSystemSounds);
  const unlisted = isCustomSound(value) && !sounds.includes(value) ? value : null;

  return (
    <div className="flex items-center gap-1">
      <SettingsSelect
        value={value ?? ""}
        aria-label={`${label}: sound`}
        title={value && isRootedPath(value) ? value : undefined}
        className="max-w-[140px] truncate"
        onChange={(e) => setProjectSound(target, e.target.value || undefined)}
      >
        <option value="">Default sound</option>
        {PROJECT_SOUND_SETS.map((set) => (
          <option key={set} value={soundSetSpec(set)}>
            {SOUND_SET_LABEL[set]}
          </option>
        ))}
        {unlisted && (
          <option value={unlisted}>
            {projectSoundLabel(unlisted)}
            {isRootedPath(unlisted) ? " (file)" : ""}
          </option>
        )}
        {sounds.length > 0 && (
          <optgroup label="System">
            {sounds.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </optgroup>
        )}
      </SettingsSelect>
      <button
        type="button"
        title="Choose audio file"
        aria-label={`Choose an audio file for ${label}`}
        onClick={() => void pickProjectSoundFile(target)}
        className={ICON_ACTION}
      >
        <FolderOpen size={12} strokeWidth={1.75} />
      </button>
    </div>
  );
}
