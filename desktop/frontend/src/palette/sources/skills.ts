import type { LpmCommandLists } from "../../lpmCommands";
import type { PaletteItem } from "../types";

export interface SkillActs {
  // Into a new tab's box as `/name `, for an agent to run.
  use: (project: string, name: string) => void;
  edit: (project: string) => void;
}

// The project on screen's lpm skills and the global ones. Return puts
// `/name ` into a new tab's box; ⌘Return opens the Skills tab.
export function skillItems(
  lists: LpmCommandLists | null,
  project: string | null,
  acts: SkillActs,
): PaletteItem[] {
  if (!lists || !project) return [];
  const commands = [...(lists.project?.commands ?? []), ...lists.global.commands];
  const seen = new Set<string>();
  return commands.flatMap((command): PaletteItem[] => {
    if (seen.has(command.name)) return [];
    seen.add(command.name);
    return [
      {
        id: `skill:${command.scope}:${command.name}`,
        kind: "skill",
        title: `/${command.name}`,
        detail: command.description || undefined,
        keywords: `${command.folder ?? ""} ${command.scope}`,
        status: command.scope === "project" ? "this project" : undefined,
        boost: Math.min(command.recentRuns ?? 0, 5),
        open: { label: "Use", run: () => acts.use(project, command.name) },
        alt: { label: "Edit", run: () => acts.edit(project) },
      },
    ];
  });
}
