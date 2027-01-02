import { savedTabSession } from "../boardCardSession";
import type { ClaudeTabOnAccount, ProjectTabsOnAccount } from "../store/claudeAccountPick";
import { claudeTabsOf, moveClaudeTabs } from "../store/claudeTabMoving";
import { useTerminalTitles } from "../store/terminalTitles";
import { isPeerName } from "./markers";

// What a paired computer may ask about this one's Claude tabs. Only the page
// knows them, those of projects it hasn't opened included, so it answers these
// itself: no Tauri command has their names, and an lpm without them says so.
export const CLAUDE_TABS = "project_claude_tabs";
export const MOVE_CLAUDE_TABS = "move_project_claude_tabs";

// Every tab of `projects`, of the copies that follow them and of those with an
// account setting of their own, without opening any of them.
export type ClaudeTabsAnswer = ProjectTabsOnAccount[];

// How many of the tabs asked for are still there, the running ones only on their
// way by then, and why any of the others stayed where they were.
export interface ClaudeTabsMoved {
  found: number;
  failed: string[];
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

// A project still marked is on a computer paired with this one: this one doesn't
// go to it on the asker's behalf.
const projectsOf = (args: Record<string, unknown>) => strings(args.projects).filter((p) => !isPeerName(p));

// Every tab, as tabs of one name are told apart by their place in the strip, but
// only the Claude tabs by name: a plain shell goes by the command it runs.
function namesOf({ tabs, names, projectName }: ProjectTabsOnAccount): Record<string, string> {
  const all = names ?? useTerminalTitles.getState().byProject[projectName] ?? {};
  const claude = new Set(tabs.map((t) => t.id));
  return Object.fromEntries(Object.entries(all).map(([id, name]) => [id, claude.has(id) ? name : ""]));
}

async function tabsHere(args: Record<string, unknown>): Promise<ClaudeTabsAnswer> {
  const asked = await claudeTabsOf(projectsOf(args));
  return asked.filter((p) => p.tabs.length > 0).map((p) => ({ ...p, names: namesOf(p) }));
}

async function moveHere(args: Record<string, unknown>): Promise<ClaudeTabsMoved> {
  const ids = strings(args.ids);
  if (typeof args.account !== "string" || !args.account) throw new Error("no Claude account given");
  // One listed by its conversation runs in a terminal by now if its project was
  // opened meanwhile.
  const asked = (p: ProjectTabsOnAccount, t: ClaudeTabOnAccount) =>
    ids.includes(t.id) || ids.includes(savedTabSession(p.projectName, t.id)?.sessionId ?? "");
  const moving = (await claudeTabsOf(projectsOf(args)))
    .map((p) => ({ ...p, tabs: p.tabs.filter((t) => asked(p, t)) }))
    .filter((p) => p.tabs.length > 0);
  const { failed } = await moveClaudeTabs(moving, args.account);
  return { found: moving.reduce((n, p) => n + p.tabs.length, 0), failed: failed.map(String) };
}

const ANSWERS: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  [CLAUDE_TABS]: tabsHere,
  [MOVE_CLAUDE_TABS]: moveHere,
};

/** The page's own answer to a paired computer's `cmd`; null for a command that
 *  is Tauri's. */
export function answerHere(cmd: string, args: unknown): Promise<unknown> | null {
  return Object.hasOwn(ANSWERS, cmd) ? ANSWERS[cmd]((args ?? {}) as Record<string, unknown>) : null;
}
