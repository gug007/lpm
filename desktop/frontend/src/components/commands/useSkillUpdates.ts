import { useCallback, useMemo } from "react";
import { SkillChanges as ReadSkillChanges } from "../../../bridge/commands";
import { toast } from "../../notifications/toast";
import { shareOtherSkill } from "../../store/lpmCommands";
import { useSkillUpdatesFor, useSkillUpdatesStore } from "../../store/skillUpdates";
import type { SkillUpdatesView } from "./skillUpdatesContext";

export function useSkillUpdates(project: string, visible: boolean): SkillUpdatesView {
  const { updates, updating } = useSkillUpdatesFor(project, visible);
  // Apart from the rest, so an open panel reads its source once, not at every update.
  const changesOf = useCallback((name: string) => ReadSkillChanges(project, name), [project]);
  return useMemo(() => {
    const sources = updates?.sources ?? [];
    const byName = new Map(sources.map((s) => [s.name, s]));
    return {
      sourceOf: (name) => byName.get(name),
      isUpdating: (name) => updating.includes(name),
      behind: sources.filter((s) => s.updateAvailable).map((s) => s.name),
      update: (names) => void useSkillUpdatesStore.getState().update(project, names),
      changesOf,
      share: (name, shared) => void shareOtherSkill(project, name, shared).catch((err) => toast.error(String(err))),
    };
  }, [updates, updating, project, changesOf]);
}
