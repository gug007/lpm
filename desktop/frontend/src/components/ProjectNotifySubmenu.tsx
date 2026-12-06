import { CornerUpLeft } from "lucide-react";
import {
  LEVELS,
  PROJECT_SOUND_SETS,
  SOUND_SET_LABEL,
  effectiveLevel,
  isCustomSound,
  projectPolicy,
  projectSoundLabel,
  soundSetSpec,
} from "../projectNotify";
import { LEVEL_ICON } from "../projectNotifyIcons";
import { setProjectNotify, setProjectSound } from "../projectNotifyActions";
import { useSettingsStore } from "../store/settings";
import { ProjectMuteSubmenu } from "./ProjectMuteSubmenu";
import { ProjectSoundItem } from "./ProjectSoundItem";
import { ProjectSoundSubmenu } from "./ProjectSoundSubmenu";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";
import { MenuCheck } from "./ui/MenuCheck";

interface ProjectNotifySubmenuProps {
  projectName: string;
  projectLabel: string;
  // The project it was duplicated from, and what the sidebar calls it.
  original: string | null;
  originalLabel: string;
  onClose: () => void;
}

const ICON = { size: 13, strokeWidth: 1.75 } as const;

/** "Notifications ▸" in a project's menu: how much it says on this computer,
 *  a mute that lifts by itself, and a sound of its own: one of lpm's sets, or
 *  a system sound or file of the user's. */
export function ProjectNotifySubmenu({ projectName, projectLabel, original, originalLabel, onClose }: ProjectNotifySubmenuProps) {
  const map = useSettingsStore((s) => s.projectNotify);
  const now = Date.now();
  const target = { name: projectName, original };
  const own = map?.[projectName];
  const follows = Boolean(original) && !own;
  const policy = projectPolicy(map, projectName, original);
  const level = policy.level ?? "all";
  const inForce = effectiveLevel(policy, now);
  const Icon = LEVEL_ICON[inForce];
  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const pickSound = (sound: string | undefined) => {
    setProjectSound(target, sound);
    onClose();
  };

  return (
    <ContextMenuSubmenu label="Notifications" icon={<Icon {...ICON} />}>
      <div className="w-60">
        {original && (
          <>
            <ContextMenuItem
              label={`Same as ${originalLabel}`}
              icon={<CornerUpLeft {...ICON} />}
              checked={follows}
              trailing={<MenuCheck on={follows} />}
              onClick={then(() => setProjectNotify(target, null))}
            />
            <ContextMenuSeparator />
          </>
        )}
        {LEVELS.map((l) => {
          const LevelIcon = LEVEL_ICON[l.id];
          return (
            <ContextMenuItem
              key={l.id}
              label={l.label}
              title={l.hint}
              icon={<LevelIcon {...ICON} />}
              checked={!follows && level === l.id}
              trailing={<MenuCheck on={!follows && level === l.id} />}
              onClick={then(() => setProjectNotify(target, { level: l.id, mutedUntil: undefined }))}
            />
          );
        })}
        <ContextMenuSeparator />
        <ProjectMuteSubmenu target={target} label={projectLabel} policy={policy} now={now} onClose={onClose} />
        <ContextMenuSeparator />
        <div className="px-3 pb-0.5 pt-1 text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
          Sound{inForce === "off" ? " · when it's on" : ""}
        </div>
        <ProjectSoundItem sound={undefined} label="Default" current={policy.sound} onPick={pickSound} />
        {PROJECT_SOUND_SETS.map((set) => (
          <ProjectSoundItem key={set} sound={soundSetSpec(set)} label={SOUND_SET_LABEL[set]} current={policy.sound} onPick={pickSound} />
        ))}
        {isCustomSound(policy.sound) && (
          <ProjectSoundItem
            sound={policy.sound}
            label={projectSoundLabel(policy.sound)}
            title={policy.sound}
            current={policy.sound}
            onPick={pickSound}
          />
        )}
        <ProjectSoundSubmenu target={target} sound={policy.sound} onClose={onClose} />
      </div>
    </ContextMenuSubmenu>
  );
}
