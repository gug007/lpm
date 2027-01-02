import { create } from "zustand";
import { PeerInvoke } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { CLAUDE_TABS, MOVE_CLAUDE_TABS, type ClaudeTabsAnswer, type ClaudeTabsMoved } from "../peer/claudeTabsHere";
import { peerLacks } from "../peer/lacks";
import { lostConnection } from "../peer/lostConnection";
import { MAIN_LOGIN } from "../claudePoolText";
import { peerRawName, prefixName } from "../peer/markers";
import { noAnswerReason } from "../peer/noAnswer";
import type { MachineClaudeAccounts } from "../peer/hostClaude";
import { MACHINE } from "../machineWords";
import { plural } from "../projectArchive";
import { twinOn } from "../sessionHandoff";
import { useAppStore } from "./app";
import { claudeAccountName, claudeMachine } from "./claudeAccountName";
import type { ProjectTabsOnAccount } from "./claudeAccountPick";
import { setClaudeAccountChoice } from "./claudeAccountPin";
import { moveClaudeTabs, tabsToMove } from "./claudeTabMoving";
import { useMachineClaudeStore } from "./machineClaude";
import { okToUseAccount } from "./orgAccountQuestion";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

/** The same projects on a connected computer, for the question about moving
 *  tabs to move theirs along. Names and ids are peer-marked. */
export interface AwayClaudeTabs {
  slug: string;
  name: string;
  projectNames: string[];
  // Null while it hasn't said, or `trouble` says why it won't.
  tabs: ProjectTabsOnAccount[] | null;
  trouble?: string;
  // The account there to move to; null until one is picked when none there is
  // surely the one picked here.
  account: string | null;
  // The one picked here isn't signed in there.
  missing?: boolean;
  // Changes account along with the projects here, whether or not a tab is ticked.
  on: boolean;
}

export const useAwayClaudeTabs = create<{ away: AwayClaudeTabs[] }>(() => ({ away: [] }));

/** Whether the projects there change account: asked to, or a tab there moves. */
export function awayChanges(away: AwayClaudeTabs, moveIds: string[]): boolean {
  return !!away.account && (away.on || (away.tabs ?? []).some((p) => p.tabs.some((t) => moveIds.includes(t.id))));
}

type Logins = Pick<MachineClaudeAccounts, "statuses" | "pool"> | null | undefined;

const planOf = (logins: Logins, id: string) => logins?.pool?.accounts.find((a) => a.id === id)?.plan;

/** The account on the other computer that is signed in as the same login, whose
 *  id and name are its own there. One address can be signed in for several
 *  organizations, each with its own bill, so it has to be on the same plan, and
 *  two such leave it to the person. `missing` when there is none. */
export function sameLoginThere(
  account: string,
  here: Logins,
  there: Logins,
): Pick<AwayClaudeTabs, "account" | "missing"> {
  const email = here?.statuses[account]?.email?.toLowerCase();
  if (!email) return { account: null };
  const plan = planOf(here, account);
  const same = Object.entries(there?.statuses ?? {}).filter(([id, s]) => {
    const theirs = planOf(there, id);
    return s.signedIn && !s.sameAs && s.email?.toLowerCase() === email && (!plan || !theirs || plan === theirs);
  });
  return same.length === 1 ? { account: same[0][0] } : { account: null, missing: same.length === 0 };
}

function marked(slug: string, p: ProjectTabsOnAccount): ProjectTabsOnAccount {
  const mark = (id: string) => prefixName(slug, id);
  return {
    ...p,
    projectName: mark(p.projectName),
    selected: p.selected && mark(p.selected),
    tabs: p.tabs.map((t) => ({ ...t, id: mark(t.id) })),
    names: Object.fromEntries(Object.entries(p.names ?? {}).map(([id, name]) => [mark(id), name])),
  };
}

/** The Claude tabs of projects on a connected computer, as it tells them: those
 *  it has yet to open included. Fails on one whose lpm is too old to say. */
export async function claudeTabsThere(slug: string, projectNames: string[]): Promise<ProjectTabsOnAccount[]> {
  const answer = (await PeerInvoke(slug, CLAUDE_TABS, { projects: projectNames.map(peerRawName) })) as ClaudeTabsAnswer;
  return answer.map((p) => marked(slug, p));
}

/** Moves tabs of a connected computer's projects, which have their account
 *  already. One open here moves in its own view, which follows it to its new
 *  terminal; that computer moves the others itself. */
export async function moveClaudeTabsThere(
  slug: string,
  projectNames: string[],
  moving: ProjectTabsOnAccount[],
  account: string,
): Promise<void> {
  const { byProject } = useProjectClaudeTabs.getState();
  const openHere = (p: ProjectTabsOnAccount, id: string) => !!byProject[p.projectName]?.ids.includes(id);
  const split = (here: boolean) =>
    moving
      .map((p) => ({ ...p, tabs: p.tabs.filter((t) => openHere(p, t.id) === here) }))
      .filter((p) => p.tabs.length > 0);
  await moveClaudeTabs(split(true), account);
  const ids = split(false).flatMap((p) => p.tabs.map((t) => peerRawName(t.id)));
  if (ids.length === 0) return;
  const name = useMachineClaudeStore.getState().aliases[slug] ?? MACHINE.anotherMachine;
  const to = claudeAccountName(projectNames[0], account);
  try {
    const args = { projects: projectNames.map(peerRawName), ids, account };
    const { found, failed } = (await PeerInvoke(slug, MOVE_CLAUDE_TABS, args)) as ClaudeTabsMoved;
    const moving = found - failed.length;
    if (moving > 0) toast.success(`${plural(moving, "tab")} on ${name} ${moving === 1 ? "is" : "are"} moving to ${to}`);
    const gone = ids.length - found;
    if (gone > 0) toast.error(`${plural(gone, "tab")} on ${name} ${gone === 1 ? "is" : "are"} no longer there`);
    if (failed.length > 0) toast.error(`Couldn't move ${plural(failed.length, "tab")} on ${name} to ${to}: ${failed[0]}`);
  } catch (err) {
    // It may have been asked before the connection went, and go on with it.
    const why = noAnswerReason(err, name) || String(err);
    if (lostConnection(String(err))) toast.error(`${name} didn't say whether its tabs moved to ${to}`, { description: why });
    else toast.error(`Couldn't move the tabs on ${name} to ${to}: ${why}`);
  }
}

function change(slug: string, next: Partial<AwayClaudeTabs>): void {
  useAwayClaudeTabs.setState((s) => ({ away: s.away.map((a) => (a.slug === slug ? { ...a, ...next } : a)) }));
}

// Counts the questions: an answer to one that was called off mustn't land in the
// next, which may be about another account or project.
let asking = 0;

async function ask({ slug, name, projectNames }: AwayClaudeTabs, account: string): Promise<void> {
  const turn = asking;
  try {
    const [there, tabs] = await Promise.all([
      useMachineClaudeStore.getState().load(slug),
      claudeTabsThere(slug, projectNames),
    ]);
    if (turn === asking) change(slug, { tabs, ...sameLoginThere(account, claudeMachine(null), there) });
  } catch (err) {
    if (turn !== asking) return;
    const old = peerLacks(CLAUDE_TABS, err) || peerLacks("host_claude_accounts", err);
    change(slug, { trouble: old ? "Needs a newer lpm" : noAnswerReason(err, name) || `${name} didn't answer.` });
  }
}

/** Asks each connected computer that has the projects, by their names, about
 *  their Claude tabs, for an account picked here. */
export function askAwayClaudeTabs(projectNames: string[], account: string): void {
  const { projects } = useAppStore.getState();
  const away = Object.entries(useMachineClaudeStore.getState().aliases).flatMap(([slug, name]): AwayClaudeTabs[] => {
    const twins = projectNames.flatMap((p) => twinOn(slug, p, projects)?.name ?? []);
    return twins.length > 0 ? [{ slug, name, projectNames: twins, tabs: null, account: null, on: false }] : [];
  });
  asking++;
  useAwayClaudeTabs.setState({ away });
  for (const a of away) void ask(a, account);
}

export function pickAwayAccount(slug: string, account: string): void {
  change(slug, { account, missing: false, on: true });
}

export function changeAwayToo(slug: string, on: boolean): void {
  change(slug, { on });
}

export function forgetAwayClaudeTabs(): void {
  asking++;
  useAwayClaudeTabs.setState({ away: [] });
}

/** Sets the account of the projects on the other computer that `changed` here,
 *  as picking it there would, then moves the ticked tabs. */
export async function moveAwayClaudeTabs(away: AwayClaudeTabs, ids: string[], changed: string[]): Promise<void> {
  const { slug, account } = away;
  const projectNames = away.projectNames.filter((p) => changed.includes(peerRawName(p)));
  if (!account || projectNames.length === 0) return;
  const moving = (set: string[]) => tabsToMove(away.tabs ?? [], ids, away.projectNames, set);
  const own = moving(projectNames).filter((p) => p.own).map((p) => p.projectName);
  if (!(await okToUseAccount([...projectNames, ...own], account, "project"))) return;
  const set = await setClaudeAccountChoice(projectNames, { kind: "pin", id: account === MAIN_LOGIN ? "" : account });
  if (set.length > 0) await moveClaudeTabsThere(slug, set, moving(set), account);
}
