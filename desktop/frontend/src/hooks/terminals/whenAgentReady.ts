import { EventsOn } from "../../../bridge/runtime";
import { readAgentDialog } from "../../agentDialogScreen";
import { captureInteractivePaneLog } from "../../components/InteractivePane";
import type { AICLI } from "../../types";
import { useTerminalCommands } from "../../store/terminalCommands";

const IDLE_MS = 250;
// An agent whose start screen keeps moving never goes quiet.
const SETTLE_MAX_MS = 3000;
// One that never asks for pastes gets the prompt anyway.
const START_MAX_MS = 60_000;
// Codex draws its box and turns paste mode on seconds before it reads keys
// properly, with only this under the box; its model or "← for agents" joins it then.
const CODEX_STARTING_RE = /^\s*\? for shortcuts\s*$/m;
const CODEX_STARTING_MAX_MS = 10_000;

const MODE_RE = /\x1b\[\?([\d;]+)([hl])/g;
const CUT_SEQUENCE_RE = /\x1b(?:\[(?:\?[\d;]*)?)?$/;

// Whether bracketed paste is on after `output`, or null when it doesn't say.
export function pasteModeIn(output: string): boolean | null {
  let on: boolean | null = null;
  for (const [, modes, set] of output.matchAll(MODE_RE)) {
    if (modes.split(";").includes("2004")) on = set === "h";
  }
  return on;
}

// Runs `action` once the agent whose launch command was just typed takes pastes.
// Quiet output alone doesn't say so: an agent prints nothing while it loads, and
// what is typed then arrives as loose keys, with no image attached and its Enter
// lost. The shell turns paste mode off to run the command and the agent turns it
// on for its own input. A question on screen (trust this folder?) holds the
// prompt until it is answered, and an agent that quit drops it, so it never runs
// as a shell command. Returns a cancel.
export function whenAgentReady(id: string, cli: AICLI, action: () => void): () => void {
  const atPrompt = () => useTerminalCommands.getState().atPrompt[id];
  let started = atPrompt() === false;
  let pasteOn = false;
  let startingSince: number | null = null;
  let cut = "";
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  const stop = () => {
    clearTimeout(idleTimer);
    clearTimeout(settleTimer);
    clearTimeout(startTimer);
    stopOutput();
    stopCommands();
  };

  const check = () => {
    clearTimeout(settleTimer);
    settleTimer = undefined;
    if (atPrompt() || readAgentDialog(id)) return;
    if (cli === "codex" && CODEX_STARTING_RE.test(captureInteractivePaneLog(id, 0))) {
      startingSince ??= performance.now();
      const left = startingSince + CODEX_STARTING_MAX_MS - performance.now();
      if (left > 0) {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(check, left);
        return;
      }
    }
    stop();
    action();
  };

  const stopOutput = EventsOn(`pty-output-${id}`, (data: string) => {
    const output = cut + data;
    cut = CUT_SEQUENCE_RE.exec(output)?.[0] ?? "";
    pasteOn = pasteModeIn(output) ?? pasteOn;
    clearTimeout(idleTimer);
    if (!pasteOn) {
      clearTimeout(settleTimer);
      settleTimer = undefined;
      return;
    }
    idleTimer = setTimeout(check, IDLE_MS);
    settleTimer ??= setTimeout(check, SETTLE_MAX_MS);
  });
  const stopCommands = useTerminalCommands.subscribe(() => {
    if (atPrompt() === false) started = true;
    else if (atPrompt() && started) stop();
  });
  const startTimer = setTimeout(() => {
    if (atPrompt()) stop();
    else if (!pasteOn) check();
  }, START_MAX_MS);

  return stop;
}
