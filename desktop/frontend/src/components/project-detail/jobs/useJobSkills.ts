import { useMemo } from "react";
import { mergeSlashCommands } from "../../../lpmCommands";
import type { SlashCommand } from "../../../slashCommands";
import { useLpmCommandLists } from "../../../store/lpmCommands";
import { GLOBAL_TERMINALS_KEY } from "../../../terminals";

const NONE: SlashCommand[] = [];

// The skills an automation's prompt can start with: its project's and the global
// ones, or only the global ones when it runs in several projects or in none.
// `reader` is a project on the computer it runs on, whose lists hold those.
export function useJobSkills(active: boolean, project: string | undefined, reader: string | undefined): SlashCommand[] {
  const lists = useLpmCommandLists(project ?? reader ?? GLOBAL_TERMINALS_KEY, active);
  return useMemo(() => {
    if (!lists) return NONE;
    return mergeSlashCommands(project ? lists : { ...lists, project: null }, NONE);
  }, [lists, project]);
}
