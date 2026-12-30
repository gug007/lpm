import type { LucideIcon } from "lucide-react";
import type { LpmCommand } from "../../lpmCommands";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { countTaken } from "./skillCopy";

interface SkillCopyRowProps {
  icon: LucideIcon;
  label: string;
  skills: LpmCommand[];
  // The names that place uses; absent until they're read.
  taken: ReadonlySet<string> | undefined;
  onCopy: () => void;
}

/** One place skills can be copied to, saying when it already has them. */
export function SkillCopyRow({ icon: Icon, label, skills, taken, onCopy }: SkillCopyRowProps) {
  const there = countTaken(skills, taken);
  const all = there === skills.length;
  return (
    <ContextMenuItem
      icon={<Icon size={12} />}
      label={label}
      disabled={all}
      trailing={
        there > 0 && (
          <span className="pl-4 text-[10.5px] text-[var(--text-muted)]">
            {all ? "Already there" : `${there} already there`}
          </span>
        )
      }
      onClick={onCopy}
    />
  );
}
