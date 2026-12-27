import { agentPromptCommand } from "../../agentPromptCommand";
import { seedPartsToText } from "../../composerValue";
import { isOneShotAgent } from "../../oneShotAgent";
import { promptAgent, withoutTask } from "../../promptSlot";
import { detectAICLI } from "../../slashCommands";
import { type CloseReach, type PaneLeaf, type TerminalInstance } from "../../paneTree";

// Client-side id for panes + browser webview labels (terminal ids come from the backend).
export function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// `background` adds the tab behind the one in view, for a tab someone else opened.
export function appendTerminal(pane: PaneLeaf, term: TerminalInstance, background = false): PaneLeaf {
  if (background) return { ...pane, tabs: [...pane.tabs, term] };
  return insertTerminal(pane, term, pane.tabs.length);
}

export function insertTerminal(pane: PaneLeaf, term: TerminalInstance, at: number): PaneLeaf {
  return {
    ...pane,
    tabs: [...pane.tabs.slice(0, at), term, ...pane.tabs.slice(at)],
    activeTabIdx: at,
    activeServiceName: undefined,
  };
}

// Seed a launched agent with its initial task the same way the generator flow
// does: fold a text prompt into the launch command as a positional argument
// (e.g. `claude '<task>'`) so the CLI submits it once it's ready. Typing it into
// the TUI after launch is unreliable — agents boot through async phases (MCP
// load, auth checks) whose pauses fool idle detection into firing mid-boot, so
// the submit is swallowed and the prompt sits unsent. Only plain-text prompts
// fold; an image prompt stays an array so it can be delivered as an isolated
// bracketed paste (the only reliable way to attach a file), and a non-agent
// command is left untouched. A one-shot agent (`claude -p`) has no TUI to paste
// into, so its image prompt folds too, with the paths as text. The prompt takes
// the place of a task the command brings of its own; a command whose task can't
// be told apart runs as it is, without the prompt.
export function foldAgentPrompt(
  cmd: string,
  prompt?: string | string[],
): { cmd: string; prompt?: string | string[] } {
  const text = Array.isArray(prompt) && isOneShotAgent(cmd) ? seedPartsToText(prompt) : prompt;
  const given = typeof text === "string" ? text.trim() : text;
  if (!given?.length || !detectAICLI(cmd)) return { cmd, prompt };
  if (!promptAgent(cmd)) return { cmd, prompt: undefined };
  if (typeof given === "string") return { cmd: agentPromptCommand(cmd, given), prompt: undefined };
  return { cmd: withoutTask(cmd), prompt };
}

// What a reused action tab is sent. While its last run is still going the
// command isn't typed into that process — only an agent prompt is delivered.
export function reuseLaunch(
  cmd: string,
  prompt: string | string[] | undefined,
  busy: boolean,
): { cmd?: string; prompt?: string | string[] } {
  return busy ? { prompt } : foldAgentPrompt(cmd, prompt);
}

// The launch identity a config terminal's tab keeps. A resumable launch (Claude)
// keeps both commands for restore. An agent CLI without a resume command yet
// (Codex learns its session id later) still keeps its startCmd: it is how the
// composer and remote clients know which agent runs in the tab, and what the
// resume command keeps its env prefix from. Other commands keep nothing, so a
// restart does not re-run them.
export function configLaunchCmds(launch: {
  startCmd: string;
  resumeCmd: string;
}): { startCmd?: string; resumeCmd?: string } {
  if (launch.resumeCmd) return { startCmd: launch.startCmd, resumeCmd: launch.resumeCmd };
  if (detectAICLI(launch.startCmd)) return { startCmd: launch.startCmd };
  return {};
}

/** The pane once the tabs around `keptId` closed: on the kept tab, or still on
 *  the one it showed when only the tabs to the right went and that one stayed. */
export function viewAfterClose(now: PaneLeaf, was: PaneLeaf, keptId: string, reach: CloseReach): PaneLeaf {
  const at = (id: string | undefined) => now.tabs.findIndex((t) => t.id === id);
  const shown = reach === "right" ? at(was.tabs[was.activeTabIdx]?.id) : -1;
  return { ...now, activeTabIdx: shown >= 0 ? shown : Math.max(0, at(keptId)) };
}

export function resolveActiveAfterClose(prevActive: number, removed: number, remaining: number): number {
  if (remaining === 0) return 0;
  if (prevActive === removed) return Math.min(removed, remaining - 1);
  if (prevActive > removed) return prevActive - 1;
  return prevActive;
}
