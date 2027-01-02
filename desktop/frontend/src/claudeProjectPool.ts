import { MAIN_LOGIN, SAME_AS_SETTINGS } from "./claudePoolText";
import { findParentProject } from "./components/ProjectNameDisplay";
import { MAIN_POOL, poolForProject, poolForProjectKey, type ClaudePool, type PoolView } from "./store/claudePool";
import type { ClaudeAccountChoice, ProjectInfo } from "./types";

type SettledChoice = Exclude<ClaudeAccountChoice, { kind: "parent" }>;

/** What the project's own keys choose. */
export function ownChoice(project: ProjectInfo): ClaudeAccountChoice {
  const { claudeAccount, claudeAccounts, parentName } = project;
  if (claudeAccount !== undefined) return { kind: "pin", id: claudeAccount };
  if (claudeAccounts === undefined) return { kind: parentName ? "parent" : "main" };
  return claudeAccounts.length > 0 ? { kind: "list", ids: claudeAccounts } : { kind: "main" };
}

/** What a copy goes by when it follows its parent. */
export function parentChoice(project: ProjectInfo, projects: ProjectInfo[]): SettledChoice {
  const parent = findParentProject(project, projects);
  const choice = parent && ownChoice(parent);
  return !choice || choice.kind === "parent" ? { kind: "main" } : choice;
}

/** The copies that change account along with the projects named, because they
 *  follow them. Not an SSH project's: its Claude signs in on its own host. */
export function followersOf(names: string[], projects: ProjectInfo[]): string[] {
  return projects
    .filter((p) => names.includes(p.parentName ?? "") && !names.includes(p.name))
    .filter((p) => !p.isRemote && ownChoice(p).kind === "parent")
    .map((p) => p.name);
}

/** The copies of the projects named that keep an account of their own. */
export function ownAccountCopiesOf(names: string[], projects: ProjectInfo[]): string[] {
  return projects
    .filter((p) => names.includes(p.parentName ?? "") && !names.includes(p.name))
    .filter((p) => !p.isRemote && ownChoice(p).kind !== "parent")
    .map((p) => p.name);
}

/** What the project's new Claude sessions go by. Mirrors claude_choice.rs: a
 *  copy with no keys of its own follows its parent's. */
export function effectiveChoice(project: ProjectInfo, projects: ProjectInfo[]): SettledChoice {
  const own = ownChoice(project);
  return own.kind === "parent" ? parentChoice(project, projects) : own;
}

// A list with no known accounts has no pool of its own and falls back to the
// main accounts.
function viewOf(project: ProjectInfo, choice: SettledChoice, pool: ClaudePool | null): PoolView | undefined {
  const main = poolForProjectKey(pool, MAIN_POOL);
  if (choice.kind !== "list") return main;
  const owner = ownChoice(project).kind === "parent" ? project.parentName : project.name;
  return (owner && poolForProject(pool, owner)) || main;
}

/** Whether the project, or the parent a copy follows, is pinned to one account. */
export function projectPinned(project: ProjectInfo, projects: ProjectInfo[]): boolean {
  return effectiveChoice(project, projects).kind === "pin";
}

/** The pool a project's new Claude sessions pick from, or undefined when it is
 *  pinned to one account. */
export function projectPool(
  project: ProjectInfo,
  projects: ProjectInfo[],
  pool: ClaudePool | null,
): PoolView | undefined {
  const choice = effectiveChoice(project, projects);
  return choice.kind === "pin" ? undefined : viewOf(project, choice, pool);
}

/** The account a project's automations run on, which never switches: its pin,
 *  else the first known account of its list, else the main login. Mirrors
 *  spawn_env without switching in claude_pool.rs. */
export function projectJobAccount(project: ProjectInfo, projects: ProjectInfo[], registered: string[]): string {
  const choice = effectiveChoice(project, projects);
  if (choice.kind === "pin") return registered.includes(choice.id) ? choice.id : MAIN_LOGIN;
  if (choice.kind === "main") return MAIN_LOGIN;
  return choice.ids.find((id) => id === MAIN_LOGIN || registered.includes(id)) ?? MAIN_LOGIN;
}

/** The account a project's new Claude sessions use, as its limits key, or null
 *  when that is the login lpm itself was started with, which only the backend
 *  knows. Mirrors account_for_project in claude_pool.rs. */
export function projectAccount(
  project: ProjectInfo,
  projects: ProjectInfo[],
  pool: ClaudePool | null,
  registered: string[],
): string | null {
  const choice = effectiveChoice(project, projects);
  if (choice.kind === "pin") return registered.includes(choice.id) ? choice.id : MAIN_LOGIN;
  return viewOf(project, choice, pool)?.current ?? null;
}

/** A choice by the names of its accounts. */
export function accountChoiceText(choice: ClaudeAccountChoice, nameOf: (id: string) => string): string {
  if (choice.kind === "pin") return nameOf(choice.id || MAIN_LOGIN);
  return choice.kind === "list" ? choice.ids.map(nameOf).join(", then ") : SAME_AS_SETTINGS;
}

/** What "Same as Settings" means right now: the main accounts in their order,
 *  with the one new sessions are on once they moved past the first. */
export function mainAccountsText(pool: ClaudePool | null, nameOf: (id: string) => string): string {
  if (!pool) return nameOf(MAIN_LOGIN);
  if (!pool.active) return `Switching is off, so ${nameOf(MAIN_LOGIN)}`;
  const view = poolForProjectKey(pool, MAIN_POOL);
  const members = view?.members.length ? view.members : [MAIN_LOGIN];
  const now = nameOf(view?.current ?? members[0]);
  if (pool.paused) return `Switching is paused, so ${now}`;
  const order = members.map(nameOf).join(", then ");
  return view?.current && view.current !== members[0] ? `${order} · now ${now}` : order;
}
