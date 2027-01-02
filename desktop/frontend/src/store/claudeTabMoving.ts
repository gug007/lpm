import { TerminalClaudeAccount } from "../../bridge/commands";
import { followersOf, ownAccountCopiesOf } from "../claudeProjectPool";
import { IS_MIRROR_WINDOW } from "../mirror";
import { isPeerName } from "../peer/markers";
import { useAppStore } from "./app";
import type { ProjectTabsOnAccount } from "./claudeAccountPick";
import { requestClaudeTabMoves } from "./claudeTabMoves";
import { useProjectClaudeTabs } from "./projectClaudeTabs";
import { moveSavedClaudeTabs, savedClaudeTabs, type SavedTabsMoved } from "./savedClaudeTabs";

/** A project's Claude tabs and the account each is on, running or not. */
export async function tabsOnAccounts(projectName: string): Promise<ProjectTabsOnAccount> {
  const open = useProjectClaudeTabs.getState().byProject[projectName];
  const project = useAppStore.getState().projects.find((p) => p.name === projectName);
  // A detached window mounts one project and read the saved tabs once, as it
  // opened: it can't tell which of the others' run in the main window.
  const canRead = project && !project.isRemote && !isPeerName(projectName) && !IS_MIRROR_WINDOW;
  if (!open && canRead) return savedClaudeTabs(projectName);
  const { ids = [], selected = null } = open ?? {};
  const tabs = await Promise.all(
    ids.map(async (id) => ({ id, from: await TerminalClaudeAccount(id).then((a) => a || null, () => null) })),
  );
  return { projectName, tabs, selected };
}

/** The same for the projects and the copies that follow them, then for their
 *  copies with an account setting of their own. */
export async function claudeTabsOf(projectNames: string[]): Promise<ProjectTabsOnAccount[]> {
  const { projects } = useAppStore.getState();
  const [theirs, own] = await Promise.all(
    [[...projectNames, ...followersOf(projectNames, projects)], ownAccountCopiesOf(projectNames, projects)].map(
      (names) => Promise.all(names.map(tabsOnAccounts)),
    ),
  );
  return [...theirs, ...own.map((p) => ({ ...p, own: true, selected: null }))];
}

/** Moves these tabs to `account`: the conversations of those that aren't
 *  running, whose outcome it answers, then the running ones, in the projects'
 *  own views. */
export async function moveClaudeTabs(moving: ProjectTabsOnAccount[], account: string): Promise<SavedTabsMoved> {
  const closed = moving.flatMap(({ projectName, tabs }) =>
    tabs.filter((t) => t.closed).map((t) => ({ projectName, session: t.id })),
  );
  // Before any project is opened below, which starts its saved tabs.
  const saved = await moveSavedClaudeTabs(closed, account);
  for (const { projectName, tabs } of moving) {
    const running = tabs.filter((t) => !t.closed);
    if (running.length === 0) continue;
    const ids = running.map((t) => t.id);
    if (projectName in useProjectClaudeTabs.getState().byProject) {
      requestClaudeTabMoves(projectName, ids, account);
      continue;
    }
    useAppStore.getState().markVisited(projectName);
    requestClaudeTabMoves(projectName, ids, account, Object.fromEntries(running.map((t) => [t.id, t.session])));
  }
  return saved;
}
