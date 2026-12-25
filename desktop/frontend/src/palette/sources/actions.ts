import { leafKey } from "../../actionIds";
import { forEachAction } from "../../actionTree";
import { findParentProject, projectDisplayName } from "../../components/ProjectNameDisplay";
import { runsOnClick } from "../../popup/appTab";
import { formatShortcut, parseShortcut } from "../../shortcutParse";
import type { ActionInfo, ProjectInfo } from "../../types";
import type { PaletteItem } from "../types";
import { whereDetail, type Machines } from "./where";

export interface ActionActs {
  run: (project: string, action: string) => void;
}

function shortcutOf(action: ActionInfo): string | undefined {
  const parsed = action.shortcut ? parseShortcut(action.shortcut) : null;
  return parsed ? formatShortcut(parsed) : undefined;
}

// Every action a click runs, in every project, nested ones too. It runs the
// way its button does, asking for its inputs and confirmation first. The
// project on screen's actions rank first and show before anything is typed.
export function actionItems(
  projects: ProjectInfo[],
  selected: string | null,
  acts: ActionActs,
  machines: Machines = {},
): PaletteItem[] {
  const items: PaletteItem[] = [];
  for (const project of projects) {
    if (project.archived) continue;
    const home = whereDetail(projectDisplayName(project, findParentProject(project, projects)), project.name, machines);
    const onScreen = project.name === selected;
    forEachAction(project.actions ?? [], (action) => {
      if (!runsOnClick(action)) return;
      items.push({
        id: `action:${project.name}:${action.name}`,
        kind: "action",
        title: action.label || leafKey(action.name),
        emoji: action.emoji || undefined,
        detail: home,
        keywords: `${action.name} ${action.cmd}`,
        shortcut: onScreen ? shortcutOf(action) : undefined,
        boost: onScreen ? 3 : 0,
        featured: onScreen,
        open: { label: "Run", run: () => acts.run(project.name, action.name) },
      });
    });
  }
  return items;
}
