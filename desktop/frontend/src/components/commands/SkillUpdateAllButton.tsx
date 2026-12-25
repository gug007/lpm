import { RefreshCw } from "lucide-react";
import { useNarrowTab } from "./narrowTab";
import { SKILL_BUTTON } from "./skillButtons";
import { useSkillUpdatesView } from "./skillUpdatesContext";

// In the Skills tab's title row while any global skill's source has a newer version.
export function SkillUpdateAllButton() {
  const { behind, isUpdating, update } = useSkillUpdatesView();
  const narrow = useNarrowTab();
  if (behind.length === 0) return null;
  const waiting = behind.filter((name) => !isUpdating(name));
  const label = waiting.length === 0 ? "Updating…" : "Update all";
  return (
    <button
      type="button"
      disabled={waiting.length === 0}
      onClick={() => update(waiting)}
      title={`${narrow ? "Update all: " : ""}${behind.length === 1 ? "1 skill has" : `${behind.length} skills have`} a newer version`}
      aria-label={narrow ? label : undefined}
      className={`${SKILL_BUTTON} inline-flex items-center gap-1.5 disabled:opacity-60 ${narrow ? "h-[26px]" : ""}`}
    >
      <RefreshCw size={12} className={waiting.length === 0 ? "animate-spin" : ""} />
      {!narrow && label}
    </button>
  );
}
