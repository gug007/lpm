import { effectiveChoice, ownChoice, parentChoice } from "./claudeProjectPool";
import { plural } from "./projectArchive";
import type { ClaudeAccountChoice, ProjectInfo } from "./types";

/** What the Claude account menu of one project, or several, offers and shows,
 *  read as if they were one. */
export interface ClaudeSelection {
  // The projects whose account can change.
  names: string[];
  // Their choice; null while they differ.
  own: ClaudeAccountChoice | null;
  // Every one of them is a copy, so all can follow their parents.
  isCopy: boolean;
  parent: ClaudeAccountChoice | null;
  note?: string;
}

function shared(choices: ClaudeAccountChoice[]): ClaudeAccountChoice | null {
  const [first, ...rest] = choices.map((choice) => JSON.stringify(choice));
  return first && rest.every((choice) => choice === first) ? choices[0] : null;
}

/** The choice the projects share, or null while they differ. A copy that follows
 *  its parent counts as on its choice, unless they all just follow theirs. */
export function sharedChoice(chosen: ProjectInfo[], projects: ProjectInfo[]): ClaudeAccountChoice | null {
  return shared(chosen.map(ownChoice)) ?? shared(chosen.map((p) => effectiveChoice(p, projects)));
}

export function claudeSelection(selected: Set<string>, projects: ProjectInfo[]): ClaudeSelection {
  const chosen = projects.filter((p) => selected.has(p.name));
  // An SSH project's Claude signs in on its own host.
  const local = chosen.filter((p) => !p.isRemote);
  const ssh = chosen.length - local.length;
  const isCopy = local.length > 0 && local.every((p) => p.parentName);

  return {
    names: local.map((p) => p.name),
    own: sharedChoice(local, projects),
    isCopy,
    parent: isCopy ? shared(local.map((p) => parentChoice(p, projects))) : null,
    note: ssh > 0 && local.length > 0 ? `${plural(ssh, "SSH project")} won't change` : undefined,
  };
}
