import { pickProjectSoundFile, setProjectSound, type NotifyTarget } from "../projectNotifyActions";
import { ProjectSoundItem } from "./ProjectSoundItem";
import { LOCAL_COMMANDS } from "./settings/machineCommands";
import { useMachineList } from "./settings/useMachineList";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";

interface ProjectSoundSubmenuProps {
  target: NotifyTarget;
  sound: string | undefined;
  onClose: () => void;
}

/** "Other sound ▸": one of this computer's system sounds, or an audio file,
 *  to play for every event in the project. */
export function ProjectSoundSubmenu({ target, sound, onClose }: ProjectSoundSubmenuProps) {
  const sounds = useMachineList(LOCAL_COMMANDS.listSystemSounds);
  const pick = (spec: string | undefined) => {
    setProjectSound(target, spec);
    onClose();
  };

  return (
    <ContextMenuSubmenu label="Other sound">
      <div className="w-48">
        {sounds.map((name) => (
          <ProjectSoundItem key={name} sound={name} label={name} current={sound} onPick={pick} />
        ))}
        {sounds.length > 0 && <ContextMenuSeparator />}
        <ContextMenuItem
          label="Choose a file…"
          title="An audio file of your own"
          onClick={() => {
            onClose();
            void pickProjectSoundFile(target);
          }}
        />
      </div>
    </ContextMenuSubmenu>
  );
}
