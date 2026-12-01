import type { OtherSkill } from "../../lpmCommands";
import { Switch } from "../ui/Switch";
import { useSkillUpdatesView } from "./skillUpdatesContext";

// Sharing a global skill not made in lpm with this person's other computers. A
// computer on an older lpm says nothing of it, and gets no switch.
export function CommandOtherShare({ skill }: { skill: OtherSkill }) {
  const { share } = useSkillUpdatesView();
  if (skill.shared === undefined) return null;
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={skill.shared}
        onClick={() => share(skill.name, !skill.shared)}
        className="flex w-fit items-center gap-2 text-[12.5px] text-[var(--text-primary)]"
      >
        <Switch checked={skill.shared} />
        Share with my computers
      </button>
      <p className="text-[11.5px] text-[var(--text-muted)]">Kept in lpm's own list, so an update can't unshare it.</p>
    </div>
  );
}
