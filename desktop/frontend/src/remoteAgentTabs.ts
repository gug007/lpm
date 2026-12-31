import { isAccountTool, type SessionAccount } from "./accountTools";
import { forEachAction } from "./actionTree";
import { launchMode } from "./agentLaunchMode";
import { isResumableProvider } from "./agentSession";
import { historyOf, mergeSessionRows, type SessionRow } from "./agentSessions";
import { closedSessions } from "./closedSessions";
import type { TerminalViewHandle } from "./components/TerminalView";
import type { TerminalStartOpts } from "./hooks/terminals/types";
import { promptAgent } from "./promptSlot";
import { DEFAULT_SHELL } from "./shells";
import { findAICLI } from "./slashCommands";
import { AI_CLI_OPTIONS, aiEfforts, aiModels, type ActionInfo, type AICLI } from "./types";

// A phone's New Tab sheet asked for an agent, with the model, level, permission
// mode and first prompt picked there ("" = the agent's own default).
export interface RemoteAgentLaunch {
  agent: string;
  model?: string;
  effort?: string;
  mode?: string;
  prompt?: string;
  // The account picked for this session alone, by the id its limits are filed
  // under; unset, the project's.
  account?: string;
  // The tab's name, when it isn't the agent's own (a to-do's title).
  label?: string;
  // The to-do this agent runs, told the tab it opened in.
  todoId?: string;
}

// A phone picked a past conversation to continue, named as its list showed it.
export interface RemoteResume {
  provider: string;
  sessionId: string;
  title?: string;
  // Asked in the chat once it's back.
  prompt?: string;
  // The to-do that chat is for, told the tab it came back in.
  todoId?: string;
}

export interface RemoteTabRequest {
  agent?: RemoteAgentLaunch;
  resume?: RemoteResume;
  // The first prompt for the agent a phone's action run opens, and the account
  // picked for that run alone.
  prompt?: string;
  account?: SessionAccount;
  // A command typed into a new plain terminal and left there to run by hand.
  typed?: string;
  // The command that puts an agent this computer doesn't have on it, run in a tab.
  install?: string;
  // Asked for at this Mac: put the project and its new tab on screen.
  focus?: boolean;
}

// What the phone's New Tab sheet offers: the agents and models the desktop's
// launch picker lists, each model with the levels it takes.
export function agentOptionsForRemote() {
  return AI_CLI_OPTIONS.map((cli) => ({
    id: cli.value,
    label: cli.label,
    models: aiModels(cli.value).map((model) => ({
      value: model.value,
      label: model.label,
      efforts: aiEfforts(cli.value, model.value).map(({ value, label }) => ({ value, label })),
    })),
  }));
}

// The project's own button for starting `cli`, when a new tab can run it as
// is: a terminal action that asks nothing and carries no task of its own.
// `prompted`: one whose agent can be handed a prompt.
export function agentLaunchAction(actions: ActionInfo[], cli: AICLI, prompted = false): ActionInfo | null {
  let found: ActionInfo | null = null;
  forEachAction(actions, (action) => {
    if (found || action.type !== "terminal" || action.children?.length) return;
    if (action.inputs?.length || action.prompt) return;
    if ((prompted ? promptAgent(action.cmd) : findAICLI(action.cmd)?.cli) === cli) found = action;
  });
  return found;
}

// The tab that opens an agent: the project's own button for it when there is
// one, else the CLI itself, pinned to the picked model, level and mode. Null for an
// agent this Mac doesn't offer.
export function agentTabCommand(
  actions: ActionInfo[],
  launch: RemoteAgentLaunch,
): { label: string; cmd: string; opts: TerminalStartOpts } | null {
  const cli = AI_CLI_OPTIONS.find((o) => o.value === launch.agent);
  if (!cli) return null;
  const launchModel = { model: launch.model ?? "", effort: launch.effort ?? "" };
  const account = launch.account && isAccountTool(cli.value) ? { tool: cli.value, id: launch.account } : undefined;
  const pinned = { launchModel, launchMode: launchMode(launch.mode), ...(account && { account }) };
  const prompt = launch.prompt?.trim() || undefined;
  const action = agentLaunchAction(actions, cli.value, prompt !== undefined);
  if (action) {
    return {
      label: launch.label || action.label,
      cmd: action.cmd,
      opts: {
        configName: action.name,
        actionName: action.name,
        emoji: action.emoji,
        color: action.color,
        prompt,
        ...pinned,
      },
    };
  }
  return { label: launch.label || cli.label, cmd: cli.value, opts: { prompt, ...pinned } };
}

// Runs an agent's install for a phone, as the new tab box's Install does.
export function runRemoteInstall(view: TerminalViewHandle | null, command: string, background: boolean): void {
  void view?.createTerminalWithCmd(command, command, { background, shell: DEFAULT_SHELL });
}

// Opens the agent a phone (or a to-do) asked for behind whatever this Mac
// shows; `onStarted` hears which tab it opened in.
export function launchRemoteAgent(
  view: TerminalViewHandle | null,
  actions: ActionInfo[],
  launch: RemoteAgentLaunch,
  background = true,
  onStarted?: (tabId: string) => void,
): void {
  if (!view) return;
  const tab = agentTabCommand(actions, launch);
  if (!tab) {
    view.createTerminal(background);
    return;
  }
  const started = view.createTerminalWithCmd(tab.label, tab.cmd, { ...tab.opts, background });
  if (onStarted) void started.then((t) => t && onStarted(t.id));
}

function resumedRow(projectName: string, resume: RemoteResume, open: Map<string, string>): SessionRow | null {
  if (!isResumableProvider(resume.provider)) return null;
  const rows = mergeSessionRows({
    history: closedSessions(projectName),
    sessions: [
      { provider: resume.provider, sessionId: resume.sessionId, title: resume.title, updatedAt: 0 },
    ],
    open,
    search: "",
  });
  return rows.find((r) => r.storeBacked && r.sessionId === resume.sessionId) ?? null;
}

// Continues the conversation exactly as picking it in Resume session does —
// the tab history's own command and name when this project closed it — unless
// a tab already holds it, which the phone opens instead.
export function resumeRemoteSession(
  view: TerminalViewHandle | null,
  projectName: string,
  resume: RemoteResume,
): void {
  const row = view && resumedRow(projectName, resume, view.liveAgentSessions());
  if (row && !row.openInTerminalId) view.resumeFromHistory(historyOf(row), true);
}

// Goes on with a to-do's chat, in the tab that has it when one is open; answers
// which tab.
export async function continueTodoChat(
  view: TerminalViewHandle | null,
  projectName: string,
  resume: RemoteResume,
  background: boolean,
): Promise<string | undefined> {
  const row = view && resumedRow(projectName, resume, new Map());
  return row ? view.continueChat(historyOf(row), background, resume.prompt) : undefined;
}
