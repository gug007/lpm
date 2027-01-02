import { create } from "zustand";
import { MAIN_LOGIN } from "../claudePoolText";
import { followersOf } from "../claudeProjectPool";
import type { ClaudeAccountChoice } from "../types";
import { peerSlugOf } from "../peer/markers";
import { claudeNeedsSignIn, signInToAccount } from "./accountSignIn";
import { useAppStore } from "./app";
import {
  askAwayClaudeTabs,
  awayChanges,
  claudeTabsThere,
  forgetAwayClaudeTabs,
  moveAwayClaudeTabs,
  moveClaudeTabsThere,
  useAwayClaudeTabs,
} from "./awayClaudeTabs";
import { claudeAccountName, claudeMachine } from "./claudeAccountName";
import { setClaudeAccountChoice } from "./claudeAccountPin";
import { okToUseAccount } from "./orgAccountQuestion";
import { claudeTabsOf, moveClaudeTabs, tabsOnAccounts } from "./claudeTabMoving";
import { useProjectClaudeTabs } from "./projectClaudeTabs";
import { saySavedTabsMoved } from "./savedClaudeTabs";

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
  // The paired computer the projects are on, when it told their tabs itself.
  there?: string;
}

// A paired computer that takes longer is asked nothing more: its tabs open here
// are known without it.
const TABS_THERE_MS = 5_000;

interface TabAccountQuestionState {
  question: TabAccountQuestion | null;
}

export const useTabAccountQuestion = create<TabAccountQuestionState>(() => ({ question: null }));

async function tabsToAskAbout(projectNames: string[]): Promise<Pick<TabAccountQuestion, "asked" | "there">> {
  const there = peerSlugOf(projectNames[0]);
  if (!there) return { asked: await claudeTabsOf(projectNames) };
  const late = new Promise<null>((done) => setTimeout(() => done(null), TABS_THERE_MS));
  const asked = await Promise.race([claudeTabsThere(there, projectNames).catch(() => null), late]);
  if (!asked) return { asked: await claudeTabsOf(projectNames) };
  // In a project open here the tab on this screen is the one meant, not the one
  // that computer happens to show.
  const { byProject } = useProjectClaudeTabs.getState();
  const selected = (p: ProjectTabsOnAccount) =>
    !p.own && p.projectName in byProject ? byProject[p.projectName].selected : p.selected;
  return { asked: asked.map((p) => ({ ...p, selected: selected(p) })), there };
}

// The last pick for a project wins, however late a computer answers an earlier one.
const picks = new Map<string, number>();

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
  const turn = (picks.get(projectNames[0]) ?? 0) + 1;
  picks.set(projectNames[0], turn);
  if (choice.kind === "pin") {
    const account = choice.id || MAIN_LOGIN;
    if (!(await claudeSignedInFirst(projectNames[0], account))) return;
    if (!(await okToUseAccount(projectNames, account, "project"))) return;
    const { asked: all, there } = await tabsToAskAbout(projectNames);
    if (picks.get(projectNames[0]) !== turn) return;
    const asked = all.filter((p) => p.tabs.some((t) => t.from !== account));
    if (asked.some((p) => !p.own)) {
      askAwayClaudeTabs(projectNames, account);
      useTabAccountQuestion.setState({
        question: { projectNames, asked, choice, account, ...(there && { there }) },
      });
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
  forgetAwayClaudeTabs();
  useTabAccountQuestion.setState({
    question: { projectNames: asked.map((p) => p.projectName), asked, choice: null, account },
  });
}

/** Moves the tabs in `moveIds` once the account is set, here and then on the
 *  connected computers that change along. */
export async function answerTabAccountQuestion(moveIds: string[]): Promise<void> {
  const { question } = useTabAccountQuestion.getState();
  if (!question) return;
  const away = useAwayClaudeTabs.getState().away.filter((a) => awayChanges(a, moveIds));
  dismissTabAccountQuestion();
  const { projectNames, asked, choice, account, there } = question;
  const set = choice ? await setClaudeAccountChoice(projectNames, choice) : projectNames;
  const changed = [...set, ...followersOf(set, useAppStore.getState().projects)];
  const moving = asked
    .map((p) => ({ ...p, tabs: p.tabs.filter((t) => moveIds.includes(t.id)) }))
    .filter((p) => p.tabs.length > 0 && (p.own ? set.length > 0 : changed.includes(p.projectName)));
  // The pick's own question was about the projects it was for, not these.
  const own = moving.filter((p) => p.own).map((p) => p.projectName);
  const ownMay = own.length === 0 || (await okToUseAccount(own, account, "tab"));
  const going = moving.filter((p) => !p.own || ownMay);
  if (there) await moveClaudeTabsThere(there, set, going, account);
  else saySavedTabsMoved(await moveClaudeTabs(going, account), claudeAccountName(projectNames[0], account));
  for (const a of away) await moveAwayClaudeTabs(a, moveIds);
}

export function dismissTabAccountQuestion(): void {
  useTabAccountQuestion.setState({ question: null });
  forgetAwayClaudeTabs();
}
