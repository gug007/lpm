import { accountChoiceText, effectiveChoice, ownChoice, parentChoice } from "./claudeProjectPool";
import { MAIN_LOGIN } from "./claudePoolText";
import { projectCodexAccount } from "./codexProjectAccount";
import { displayNameForProjectName, findParentProject } from "./components/ProjectNameDisplay";
import { peerSlugOf } from "./peer/markers";
import type { ClaudeAccountChoice, CodexAccount, ProjectInfo } from "./types";

/** A project in the list an account's row opens. */
export interface AccountProject {
  name: string;
  label: string;
  // It always uses the account.
  on: boolean;
  // What its new sessions go by now, by name.
  uses: string;
}

/** The projects whose agents sign in on the machine: this one, or the paired
 *  one `host`. Not an SSH project's, whose agents sign in on its own host. */
export function projectsOn(host: string | null, projects: ProjectInfo[]): ProjectInfo[] {
  return projects.filter((p) => !p.isRemote && peerSlugOf(p.name) === host);
}

export function claudeAccountProjects(
  account: string,
  host: string | null,
  projects: ProjectInfo[],
  nameOf: (id: string) => string,
): AccountProject[] {
  return projectsOn(host, projects).map((project) => {
    const choice = effectiveChoice(project, projects);
    const on = choice.kind === "pin" && (choice.id || MAIN_LOGIN) === account;
    const label = displayNameForProjectName(project.name, projects);
    return { name: project.name, label, on, uses: accountChoiceText(choice, nameOf) };
  });
}

/** What a project taken off an account goes back to: the accounts from
 *  Settings, which a copy whose parent uses them gets by following it. */
export function choiceOffAccount(project: ProjectInfo, projects: ProjectInfo[]): ClaudeAccountChoice {
  const follows = !!project.parentName && ownChoice(project).kind !== "parent";
  return follows && parentChoice(project, projects).kind === "main" ? { kind: "parent" } : { kind: "main" };
}

export function codexAccountProjects(
  account: string,
  host: string | null,
  projects: ProjectInfo[],
  accounts: CodexAccount[],
  nameOf: (id: string) => string,
): AccountProject[] {
  return projectsOn(host, projects).map((project) => {
    const uses = projectCodexAccount(project, projects, accounts) ?? MAIN_LOGIN;
    const label = displayNameForProjectName(project.name, projects);
    return { name: project.name, label, on: uses === account, uses: nameOf(uses) };
  });
}

/** What a project taken off a Codex account goes back to: the main login, which
 *  a copy whose parent is on it gets by following it. */
export function codexChoiceOffAccount(
  project: ProjectInfo,
  projects: ProjectInfo[],
  accounts: CodexAccount[],
): string | null {
  const parent = findParentProject(project, projects);
  const follows = project.codexAccount !== undefined && !!parent;
  return follows && projectCodexAccount(parent, projects, accounts) === MAIN_LOGIN ? null : "";
}
