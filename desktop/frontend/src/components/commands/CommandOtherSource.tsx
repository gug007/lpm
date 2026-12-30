import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SKILL_BUTTON } from "./skillButtons";
import { SkillChangesPanel } from "./SkillChangesPanel";
import { useSkillUpdatesView } from "./skillUpdatesContext";
import { SkillUpdateBadge } from "./SkillUpdateBadge";

const LABEL = "text-[11.5px] font-medium text-[var(--text-muted)]";

// Where a global skill not made in lpm came from, and its Update when the source
// has a newer version, with what that would change.
export function CommandOtherSource({ name }: { name: string }) {
  const { sourceOf, isUpdating, update } = useSkillUpdatesView();
  const [open, setOpen] = useState(false);
  const source = sourceOf(name);
  if (!source) return null;
  const busy = isUpdating(name);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div className="flex flex-col gap-1.5">
      <span className={LABEL}>Source</span>
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12.5px]">
        <span className="text-[var(--text-secondary)]">{source.kind === "skills" ? "skills.sh" : "Git clone"}</span>
        <span className="min-w-0 truncate font-mono text-[12px] text-[var(--text-primary)]">{source.label}</span>
        {source.updateAvailable && (
          <>
            <SkillUpdateBadge />
            <button
              type="button"
              disabled={busy}
              onClick={() => update([name])}
              className={`${SKILL_BUTTON} disabled:opacity-60`}
            >
              {busy ? "Updating…" : "Update"}
            </button>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className={`flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
                open ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
              }`}
            >
              What changed
              <Chevron size={12} aria-hidden />
            </button>
          </>
        )}
      </div>
      {open && source.updateAvailable && <SkillChangesPanel name={name} />}
      {source.problem && <p className="text-[11.5px] text-[var(--text-muted)]">{source.problem}</p>}
    </div>
  );
}
