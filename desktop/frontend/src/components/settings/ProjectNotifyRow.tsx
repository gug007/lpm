import { FolderOpen, Play, RotateCcw } from "lucide-react";
import { LEVELS, effectiveLevel, isMuted, type ProjectNotify, type ProjectNotifyLevel } from "../../projectNotify";
import {
  pickProjectSoundFile,
  previewProjectSound,
  setProjectNotify,
  unmuteProject,
  type NotifyTarget,
} from "../../projectNotifyActions";
import { LEVEL_ICON } from "../../projectNotifyIcons";
import { whenInSentence } from "../../sendLater/time";
import { SettingsSelect } from "../SettingsSelect";
import { ICON_ACTION, TEXT_ACTION } from "../ui/buttons";
import { ProjectSoundPicker } from "./ProjectSoundPicker";

interface ProjectNotifyRowProps {
  target: NotifyTarget;
  policy: ProjectNotify;
  label: string;
  // The project is one the sidebar has.
  listed: boolean;
  now: number;
}

// One project made quieter or given its own sound: a single line where there's
// room, else its two menus move to a line of their own under the name.
export function ProjectNotifyRow({ target, policy, label, listed, now }: ProjectNotifyRowProps) {
  const Icon = LEVEL_ICON[effectiveLevel(policy, now)];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--border)] px-4 py-2.5 last:border-b-0">
      <Icon size={13} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-[13px] ${listed ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}>
          {label}
        </div>
        {isMuted(policy, now) && (
          <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            Muted until {whenInSentence(policy.mutedUntil!, now)}
            <button type="button" onClick={() => unmuteProject(target)} className={TEXT_ACTION}>
              Unmute
            </button>
          </div>
        )}
      </div>
      <div className="order-last flex w-full min-w-0 gap-2 pl-[25px] @min-[640px]:order-none @min-[640px]:w-auto @min-[640px]:gap-3 @min-[640px]:pl-0">
        <div className="min-w-0 flex-[10_1_0] @min-[640px]:flex-none">
          <SettingsSelect
            value={policy.level ?? "all"}
            aria-label={`${label}: notifications`}
            className="truncate"
            fullWidth
            onChange={(e) => setProjectNotify(target, { level: e.target.value as ProjectNotifyLevel })}
          >
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </SettingsSelect>
        </div>
        <div className="min-w-0 flex-[7_1_0] @min-[640px]:max-w-[140px] @min-[640px]:flex-none">
          <ProjectSoundPicker target={target} value={policy.sound} label={label} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 @min-[640px]:-ml-2 @min-[640px]:gap-3">
        <button
          type="button"
          title="Choose audio file"
          aria-label={`Choose an audio file for ${label}`}
          onClick={() => void pickProjectSoundFile(target)}
          className={ICON_ACTION}
        >
          <FolderOpen size={12} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          title="Play"
          aria-label={`Play ${label}'s sound`}
          onClick={() => previewProjectSound(policy.sound)}
          className={ICON_ACTION}
        >
          <Play size={12} strokeWidth={2} />
        </button>
        <button
          type="button"
          title={target.original ? "Same as the project it was copied from" : "Back to normal"}
          aria-label={`Reset ${label}`}
          onClick={() => setProjectNotify(target, null)}
          className={ICON_ACTION}
        >
          <RotateCcw size={12} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
