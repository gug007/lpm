import { queryTokens } from "./palette/match";

export interface ProjectOption {
  value: string;
  label: string;
}

/** The longest list of projects read at a glance, with no field to search it. */
export const PROJECTS_WITHOUT_SEARCH = 8;

/** The projects whose name holds every word typed, in the order they came. */
export function matchingProjects(options: ProjectOption[], query: string): ProjectOption[] {
  const tokens = queryTokens(query);
  if (tokens.length === 0) return options;
  return options.filter((o) => {
    const label = o.label.toLowerCase();
    return tokens.every((t) => label.includes(t));
  });
}
