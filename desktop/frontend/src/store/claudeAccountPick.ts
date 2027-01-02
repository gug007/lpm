import { create } from "zustand";
import { TerminalClaudeAccount } from "../../bridge/commands";
import { MAIN_LOGIN } from "../claudePoolText";
import { followersOf, ownAccountCopiesOf } from "../claudeProjectPool";
import { IS_MIRROR_WINDOW } from "../mirror";
import type { ClaudeAccountChoice } from "../types";
import { isPeerName, peerSlugOf } from "../peer/markers";
import { claudeNeedsSignIn, signInToAccount } from "./accountSignIn";
import { useAppStore } from "./app";
import { claudeAccountName, claudeMachine } from "./claudeAccountName";
import { setClaudeAccountChoice } from "./claudeAccountPin";
import { okToUseAccount } from "./orgAccountQuestion";
import { requestClaudeTabMoves } from "./claudeTabMoves";
import { useProjectClaudeTabs } from "./projectClaudeTabs";
import { moveSavedClaudeTabs, savedClaudeTabs } from "./savedClaudeTabs";

export interface ClaudeTabOnAccount {
  // Its terminal, or its conversation while it isn't running.
  id: string;
  // The account it runs on; null when unknown.
  from: string | null;
  // Saved by a project not opened since lpm started, with no terminal running.
  closed?: boolean;
  // The conversation of one still running there, to find it by once its project
  // is open.
  session?: string;
}

// A project's Claude tabs, in tab-strip order.
export interface ProjectTabsOnAccount {
  projectName: string;
  tabs: ClaudeTabOnAccount[];
  selected: string | null;
  // What its saved tabs are called, while the project isn't open to say.
  names?: Record<string, string>;
  // A copy with its own account, which a pick for its parent doesn't change.
  own?: boolean;
}

export interface TabAccountQuestion {
  // Every project the account was picked for, and those of them and of the
  // copies that follow them to ask about.
  projectNames: string[];
  asked: ProjectTabsOnAccount[];
  // Null when lpm moved the new sessions itself: only the tabs are left to move.
  choice: ClaudeAccountChoice | null;
  account: string;
}

interface TabAccountQuestionState {
  question: TabAccountQuestion | null;
}

export const useTabAccountQuestion = create<TabAccountQuestionState>(() => ({ question: null }));

async function tabsOnAccounts(projectName: string): Promise<ProjectTabsOnAccount> {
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

/** Signs the account in when it is signed out; false when that was called off. */
export async function claudeSignedInFirst(projectName: string, account: string): Promise<boolean> {
  const host = peerSlugOf(projectName);
  if (!claudeNeedsSignIn(host, claudeMachine(host), account)) return true;
  return signInToAccount("claude", host, { id: account, label: claudeAccountName(projectName, account) });
}

/** Picks the account new Claude sessions use in the projects, all on one
 *  machine, and in the copies that follow them. Picking one account while some
 *  of their Claude tabs run on another first asks which of those move too, and
 *  picking one an organization may pay for asks about that before it. One that
 *  is signed out is signed in before anything changes. */
export async function pickClaudeAccount(projectNames: string[], choice: ClaudeAccountChoice): Promise<void> {
  if (projectNames.length === 0) return;
  if (choice.kind === "pin") {
    const account = choice.id || MAIN_LOGIN;
    if (!(await claudeSignedInFirst(projectNames[0], account))) return;
    if (!(await okToUseAccount(projectNames, account, "project"))) return;
    const { projects } = useAppStore.getState();
    const leftBehind = async (names: string[]) =>
      (await Promise.all(names.map(tabsOnAccounts))).filter((p) => p.tabs.some((t) => t.from !== account));
    const asked = await leftBehind([...projectNames, ...followersOf(projectNames, projects)]);
    if (asked.length > 0) {
      const own = await leftBehind(ownAccountCopiesOf(projectNames, projects));
      asked.push(...own.map((p) => ({ ...p, own: true, selected: null })));
      useTabAccountQuestion.setState({ question: { projectNames, asked, choice, account } });
      return;
    }
  }
  await setClaudeAccountChoice(projectNames, choice);
}

/** The projects' Claude tabs that are on `account`, running or not. */
export async function tabsLeftOn(projectNames: string[], account: string): Promise<ProjectTabsOnAccount[]> {
  const open = await Promise.all(projectNames.map(tabsOnAccounts));
  return open
    .map((p) => ({ ...p, tabs: p.tabs.filter((t) => t.from === account) }))
    .filter((p) => p.tabs.length > 0);
}

/** Asks which open tabs move to the account lpm switched new sessions to. */
export function askToMoveTabs(asked: ProjectTabsOnAccount[], account: string): void {
  useTabAccountQuestion.setState({
    question: { projectNames: asked.map((p) => p.projectName), asked, choice: null, account },
  });
}

export async function answerTabAccountQuestion(moveIds: string[]): Promise<void> {
  const { question } = useTabAccountQuestion.getState();
  if (!question) return;
  useTabAccountQuestion.setState({ question: null });
  const { projectNames, asked, choice, account } = question;
  const set = choice ? await setClaudeAccountChoice(projectNames, choice) : projectNames;
  const changed = [...set, ...followersOf(set, useAppStore.getState().projects)];
  const moving = asked
    .map((p) => ({ ...p, tabs: p.tabs.filter((t) => moveIds.includes(t.id)) }))
    .filter((p) => p.tabs.length > 0 && (p.own ? set.length > 0 : changed.includes(p.projectName)));
  // The pick's own question was about the projects it was for, not these.
  const own = moving.filter((p) => p.own).map((p) => p.projectName);
  const ownMay = own.length === 0 || (await okToUseAccount(own, account, "tab"));
  const going = moving.filter((p) => !p.own || ownMay);
  const closed = going.flatMap(({ projectName, tabs }) =>
    tabs.filter((t) => t.closed).map((t) => ({ projectName, session: t.id })),
  );
  // Before any project is opened below, which starts its saved tabs.
  if (closed.length > 0) await moveSavedClaudeTabs(closed, account, claudeAccountName(closed[0].projectName, account));
  for (const { projectName, tabs } of going) {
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
}

export function dismissTabAccountQuestion(): void {
  useTabAccountQuestion.setState({ question: null });
}
