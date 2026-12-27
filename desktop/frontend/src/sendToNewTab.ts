import { isImagePath, quoteImagePathForPaste } from "./composerValue";
import { providerMeta } from "./agentStatus";
import { splitByImageTokens } from "./components/composerEditor";
import { loadNewTabMemory, modelName } from "./newTabPick";
import type { RemoteAgentLaunch } from "./remoteAgentTabs";
import type { SendTargetRow } from "./sendTargets";
import { useAppStore } from "./store/app";
import { shellQuote } from "./terminal-io";
import { AI_CLI_OPTIONS, type AICLI } from "./types";

// The agents a computer has, for a new tab to start. By the short name each goes
// by once there are more than fit in full.
export function newTabAgents(installed: Record<string, boolean>): { value: AICLI; label: string }[] {
  const found = AI_CLI_OPTIONS.filter((o) => installed[o.value]);
  return found.map((o) => ({ value: o.value, label: found.length > 2 ? providerMeta(o.value).short : o.label }));
}

/** The agent new tabs start before one is picked: the source tab's, where it is installed. */
export function newTabAgentFor(sourceAgent: string, agents: { value: AICLI }[]): AICLI {
  const has = (agent: string) => agents.length === 0 || agents.some((a) => a.value === agent);
  const own = AI_CLI_OPTIONS.find((o) => o.value === sourceAgent)?.value;
  if (own && has(own)) return own;
  const first = AI_CLI_OPTIONS[0].value;
  return has(first) ? first : agents[0].value;
}

// The agent a prompt sent to a new tab starts: the one it was written for, else
// Claude, with the model and level last picked for it in the + popup.
export function newTabAgent(sourceAgent: string): { launch: RemoteAgentLaunch; label: string; detail: string } {
  const cli = AI_CLI_OPTIONS.find((o) => o.value === sourceAgent) ?? AI_CLI_OPTIONS[0];
  const pick = loadNewTabMemory()[cli.value as AICLI];
  return {
    launch: { agent: cli.value, model: pick.model, effort: pick.effort },
    label: `New ${cli.label} tab`,
    detail: pick.model ? modelName(cli.value, pick.model) : "",
  };
}

// The prompt as an agent starting with it reads it: each image chip becomes
// its file's path, quoted the way a paste would bring it.
export function promptWithImagePaths(text: string, images: Record<string, string>): string {
  return splitByImageTokens(text)
    .map((s) => {
      const path = s.image === null ? undefined : images[s.image];
      if (path === undefined) return s.text;
      return ` ${isImagePath(path) ? quoteImagePathForPaste(path) : shellQuote(path)} `;
    })
    .join("")
    .trim();
}

// Opens the agent in a new tab of `projectName`, behind whatever that project
// shows the way a phone's New Tab does unless `focus` puts it on screen; the
// project need not be open.
export function startPromptInNewTab(
  projectName: string,
  launch: RemoteAgentLaunch,
  text: string,
  images: Record<string, string>,
  focus = false,
): void {
  useAppStore
    .getState()
    .triggerRemoteAction(projectName, null, undefined, undefined, {
      agent: { ...launch, prompt: promptWithImagePaths(text, images) },
      focus,
    });
}

// Opens a plain terminal in `projectName`, on screen, with `command` typed at
// its prompt for the user to read and run.
export function typeInNewTerminal(projectName: string, command: string): void {
  useAppStore.getState().triggerRemoteAction(projectName, null, undefined, undefined, { typed: command, focus: true });
}

export function sentToastText(row: SendTargetRow, mode: "send" | "move"): string {
  if (row.launch) return `Started a new tab in ${row.projectLabel}`;
  return mode === "move" ? `Moved to ${row.label}` : `Sent to ${row.label}`;
}

export function openSentTarget(row: SendTargetRow): void {
  const app = useAppStore.getState();
  if (row.launch) app.selectProject(row.projectName);
  else app.focusProjectTerminal(row.projectName, row.terminalId);
}
