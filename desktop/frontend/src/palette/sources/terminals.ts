import { displayNameForProjectName } from "../../components/ProjectNameDisplay";
import type { ProjectInfo } from "../../types";
import type { PaletteItem } from "../types";
import { whereDetail, type Machines } from "./where";

export interface TerminalActs {
  openIn: (project: string) => void;
}

interface TerminalPlaces {
  projects: ProjectInfo[];
  /** The project on screen, or the one that last was. */
  current: string | null;
  /** The key the Terminals page keeps its tabs under. */
  globalKey: string;
  machines?: Machines;
}

const LEADS = "new terminal shell";

// A new terminal in the project the user is in or was in last, and one on the
// Terminals page, both first once "terminal", "shell" or "new" is typed. Every
// other project has one too, listed only when the query names it.
export function newTerminalItems(
  { projects, current, globalKey, machines = {} }: TerminalPlaces,
  acts: TerminalActs,
): PaletteItem[] {
  const item = (project: string, where: string | undefined, needs?: readonly string[]): PaletteItem => ({
    id: `new-terminal:${project}`,
    kind: "command",
    title: "New terminal",
    icon: "add",
    detail: where,
    keywords: `shell tab ${project}`,
    leads: LEADS,
    needs,
    open: { label: "Open", run: () => acts.openIn(project) },
  });
  const ofProject = (name: string, needs?: (label: string) => readonly string[]) => {
    const label = displayNameForProjectName(name, projects);
    return item(name, whereDetail(label, name, machines), needs?.(label));
  };
  const here = projects.find((p) => p.name === current);
  return [
    ...(here ? [ofProject(here.name)] : []),
    item(globalKey, "Terminals"),
    ...projects
      .filter((p) => p !== here)
      .map((p) => ofProject(p.name, (label) => [LEADS, `${label} ${p.name}`])),
  ];
}
