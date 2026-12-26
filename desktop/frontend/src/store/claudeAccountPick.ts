import { create } from "zustand";
import { TerminalClaudeAccount } from "../../bridge/commands";
import { followersOf } from "../claudeCopies";
import { MAIN_LOGIN } from "../claudePoolText";
import type { ClaudeAccountChoice } from "../types";
import { useAppStore } from "./app";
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
  // Every project the account was picked for, the copies that follow them to
  // it, and those of them all to ask about.
  projectNames: string[];
  followers: string[];
  asked: ProjectTabsOnAccount[];
  choice: ClaudeAccountChoice;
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

/** Picks the account new Claude sessions use in the projects, all on one
 *  machine, and in the copies that follow them. Picking one account while some
 *  of their Claude tabs run on another first asks which of those move too, and
 *  picking one an organization may pay for asks about that before anything
 *  else. */
export async function pickClaudeAccount(projectNames: string[], choice: ClaudeAccountChoice): Promise<void> {
  if (projectNames.length === 0) return;
  if (choice.kind === "pin") {
    const account = choice.id || MAIN_LOGIN;
    const followers = followersOf(projectNames, useAppStore.getState().projects);
    const reached = [...projectNames, ...followers];
    if (!(await okToUseAccount(reached, account, "project"))) return;
    const open = await Promise.all(reached.map(tabsOnAccounts));
    const asked = open.filter((p) => p.tabs.some((t) => t.from !== account));
    if (asked.length > 0) {
      useTabAccountQuestion.setState({ question: { projectNames, followers, asked, choice, account } });
      return;
    }
  }
  await setClaudeAccountChoice(projectNames, choice);
}

export async function answerTabAccountQuestion(moveIds: string[]): Promise<void> {
  const { question } = useTabAccountQuestion.getState();
  if (!question) return;
  useTabAccountQuestion.setState({ question: null });
  const { projectNames, asked, choice, account } = question;
  const set = await setClaudeAccountChoice(projectNames, choice);
  const changed = [...set, ...followersOf(set, useAppStore.getState().projects)];
  for (const { projectName, tabs } of asked) {
    const ids = tabs.filter((t) => moveIds.includes(t.id)).map((t) => t.id);
    if (ids.length > 0 && changed.includes(projectName)) requestClaudeTabMoves(projectName, ids, account);
  }
}

export function dismissTabAccountQuestion(): void {
  useTabAccountQuestion.setState({ question: null });
}
