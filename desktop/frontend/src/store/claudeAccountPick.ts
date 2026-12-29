import { create } from "zustand";
import { TerminalClaudeAccount } from "../../bridge/commands";
import { MAIN_LOGIN } from "../claudePoolText";
import { followersOf } from "../claudeProjectPool";
import type { ClaudeAccountChoice } from "../types";
import { peerSlugOf } from "../peer/markers";
import { claudeNeedsSignIn, signInToAccount } from "./accountSignIn";
import { useAppStore } from "./app";
import { claudeAccountName, claudeMachine } from "./claudeAccountName";
import { setClaudeAccountChoice } from "./claudeAccountPin";
import { okToUseAccount } from "./orgAccountQuestion";
import { requestClaudeTabMoves } from "./claudeTabMoves";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

export interface ClaudeTabOnAccount {
  id: string;
  // The account it runs on; null when unknown.
  from: string | null;
}

// A project's Claude tabs, in tab-strip order.
export interface ProjectTabsOnAccount {
  projectName: string;
  tabs: ClaudeTabOnAccount[];
  selected: string | null;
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
  const { ids = [], selected = null } = useProjectClaudeTabs.getState().byProject[projectName] ?? {};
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
    const reached = [...projectNames, ...followersOf(projectNames, useAppStore.getState().projects)];
    const open = await Promise.all(reached.map(tabsOnAccounts));
    const asked = open.filter((p) => p.tabs.some((t) => t.from !== account));
    if (asked.length > 0) {
      useTabAccountQuestion.setState({ question: { projectNames, asked, choice, account } });
      return;
    }
  }
  await setClaudeAccountChoice(projectNames, choice);
}

/** The projects' open Claude tabs that run on `account`. */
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
  for (const { projectName, tabs } of asked) {
    const ids = tabs.filter((t) => moveIds.includes(t.id)).map((t) => t.id);
    if (ids.length > 0 && changed.includes(projectName)) requestClaudeTabMoves(projectName, ids, account);
  }
}

export function dismissTabAccountQuestion(): void {
  useTabAccountQuestion.setState({ question: null });
}
