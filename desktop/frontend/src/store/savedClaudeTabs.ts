import { ClaudeSessionAccount, MoveSavedClaudeSession, TerminalClaudeAccount, TerminalExists } from "../../bridge/commands";
import { agentProviderOfCommand, agentSessionRefOf, claudeResumeSessionId } from "../agentSession";
import { restoringTabsOf, savedTreeOf } from "../hooks/terminals/restoringTabs";
import { toast } from "../notifications/toast";
import { terminalDisplayLabel } from "../paneTree";
import { plural } from "../projectArchive";
import { dropContinueAtReset } from "../sendLater/limitContinue";
import { collectPersistedTabs, getProjectTerminals, type PersistedTab } from "../terminals";
import type { ClaudeTabOnAccount, ProjectTabsOnAccount } from "./claudeAccountPick";
import { requestClaudeTabMoves } from "./claudeTabMoves";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

// The Claude tabs of a project this window hasn't opened since lpm started, as
// it saved them. Reopened, a tab runs on the account that holds its
// conversation, so moving the conversation is all it takes to move the tab.

const sessionOf = (tab: PersistedTab) => tab.agentSession ?? agentSessionRefOf(tab.resumeCmd);

function runsClaude(tab: PersistedTab): boolean {
  if (tab.page || tab.agentEnded) return false;
  return (sessionOf(tab)?.provider ?? agentProviderOfCommand(tab.startCmd ?? tab.resumeCmd)) === "claude";
}

// One that isn't running goes by its conversation. Without one saved there is
// nothing to move: it starts on the account the project uses by then.
async function onAccount(tab: PersistedTab, projectName: string): Promise<ClaudeTabOnAccount | null> {
  if (!runsClaude(tab)) return null;
  // The terminal host may have kept it running over a restart of lpm.
  const terminal = tab.keptId ?? tab.id;
  if (terminal && (await TerminalExists(terminal).catch(() => false))) {
    const from = await TerminalClaudeAccount(terminal).then((a) => a || null, () => null);
    return { id: terminal, from, session: sessionOf(tab)?.sessionId };
  }
  // Opened here by a paired computer, which brings it back itself.
  if (tab.id && !tab.restoreHere) return null;
  const session = claudeResumeSessionId(tab.resumeCmd);
  const from = session && (await ClaudeSessionAccount(projectName, session).catch(() => null));
  return session && from ? { id: session, from, closed: true } : null;
}

export async function savedClaudeTabs(projectName: string): Promise<ProjectTabsOnAccount> {
  const tree = savedTreeOf(projectName);
  const saved = collectPersistedTabs(tree ?? undefined);
  const strip = restoringTabsOf(tree, getProjectTerminals(projectName).focusedPanePath);
  const found = await Promise.all(saved.map((tab) => onAccount(tab, projectName)));
  const tabs: ClaudeTabOnAccount[] = [];
  const names: Record<string, string> = {};
  let selected: string | null = null;
  found.forEach((tab, i) => {
    const shown = strip!.tabs[i];
    names[tab?.id ?? shown.id] = terminalDisplayLabel(shown);
    if (!tab || tabs.some((t) => t.id === tab.id)) return;
    tabs.push(tab);
    if (shown.id === strip!.activeId && !tab.closed) selected = tab.id;
  });
  return { projectName, tabs, selected, names };
}

export interface SavedTabMove {
  projectName: string;
  session: string;
}

export interface SavedTabsMoved {
  moved: number;
  failed: unknown[];
}

// As moving a running tab does: on the new account there is no reset to wait for.
function dropContinues(projectName: string, session: string): void {
  for (const tab of collectPersistedTabs(savedTreeOf(projectName) ?? undefined)) {
    if (tab.historyKey && claudeResumeSessionId(tab.resumeCmd) === session) dropContinueAtReset(projectName, tab.historyKey);
  }
}

/** Moves the conversations of tabs that aren't running, one at a time, for
 *  their projects to go on with on `account` once they are opened. */
export async function moveSavedClaudeTabs(moves: SavedTabMove[], account: string): Promise<SavedTabsMoved> {
  const failed: unknown[] = [];
  let moved = 0;
  for (const { projectName, session } of moves) {
    // Opened since it was listed: Claude runs in it, and writes to a conversation
    // by its path, so that has to move the way a running tab does.
    if (projectName in useProjectClaudeTabs.getState().byProject) {
      requestClaudeTabMoves(projectName, [session], account);
      continue;
    }
    await MoveSavedClaudeSession(projectName, session, account).then(
      () => {
        moved++;
        dropContinues(projectName, session);
      },
      (err) => failed.push(err),
    );
  }
  return { moved, failed };
}

export function saySavedTabsMoved({ moved, failed }: SavedTabsMoved, label: string): void {
  if (moved > 0) toast.success(`${plural(moved, "tab")} that ${moved === 1 ? "isn't" : "aren't"} running will open on ${label}`);
  if (failed.length > 0) {
    toast.error(`Couldn't move ${plural(failed.length, "tab")} to ${label}: ${String(failed[0])}`);
  }
}
