import { useCallback, useEffect, useRef } from "react";
import { claudeCurrentPick, claudeShownModel } from "../claudeReadback";
import { codexCurrentPick, type ModelPick, type SwitchableCLI } from "../agentModelSwitch";
import {
  captureInteractivePaneLog,
  interactivePaneOutputAt,
} from "../components/InteractivePane";
import {
  agentModelPick,
  mergeAgentModelPick,
  setAgentModelName,
} from "../store/agentModelPicks";
import type { AgentSessionRef } from "../agentSession";
import { loadAgentModels, machineOf } from "../agentModelCatalogLoad";
import { applyClaude } from "./claudeModelSwitch";
import { applyCodex } from "./codexModelSwitch";
import { useModelSwitching, whileSwitching } from "./modelSwitchLock";
import type { ModelSwitchRun } from "./modelSwitchRun";
import { useClaudeSessionLevel } from "./useClaudeSessionLevel";

export { heldBySwitch, isSwitchingModel } from "./modelSwitchLock";

// How far back a readback looks for what the agent runs. Claude's statements of
// its level — the welcome banner, an "/effort" confirmation, the chip that
// follows one — all scroll off the viewport; Codex keeps its own status line
// live, so for it the viewport alone would do.
const READBACK_LINES = 200;
// The pane is re-read when its output stamp moves, checked this often; a burst
// of output is collapsed into one read after it goes quiet.
const READBACK_POLL_MS = 500;
const READBACK_SETTLE_MS = 300;

// Opening the menu asks the CLI's computer for its list again past this age,
// so a model it gained since shows the next time the menu opens.
const MENU_LIST_FRESH_MS = 30_000;

export interface AgentModelSwitch {
  /** True while a switch is in flight; the menu locks so two can't interleave. */
  applying: boolean;
  /** Point the running agent at a model, an effort level, or both. Whichever
   *  half is omitted is left as it is. */
  apply: (want: Partial<ModelPick>) => void;
  /** Re-read what the agent runs now, for CLIs that print it (Codex), and hand
   *  the reading back. Cheap and synchronous — called when the menu opens, whose
   *  own `pick` prop is a render too old to carry it. */
  refresh: () => ModelPick;
  /** The computer the agent runs on ("" for this one), whose CLI's models the
   *  menu offers. */
  machine: string;
}

interface Options {
  terminalId: string;
  /** Project the terminal belongs to, for reading its agent's transcript. */
  projectName: string;
  /** Null for a terminal running no switchable agent, which leaves the hook
   *  inert — it is still called, since hooks can't be conditional. */
  cli: SwitchableCLI | null;
  /** The agent conversation behind this terminal, when its transcript is
   *  readable on this Mac. Null leaves the readback to the pane alone. */
  session: AgentSessionRef | null;
  /** The composer's own delivery path — a gated paste plus a verified CR, which
   *  is what gets a slash command past an agent's async redraw. It already warns
   *  the user itself when a terminal won't take input, so a false return here is
   *  handled, not reported again. */
  submit: (text: string) => boolean;
}

export function useAgentModelSwitch({
  terminalId,
  projectName,
  cli,
  session,
  submit,
}: Options): AgentModelSwitch {
  const applying = useModelSwitching(terminalId);
  // The composer rebuilds its submit closure every render; read it through a ref
  // so `apply` keeps one identity and the button doesn't re-render with the host.
  const submitRef = useRef(submit);
  submitRef.current = submit;

  // The visible screen only, never scrollback: Codex redraws its whole viewport,
  // so a picker that has already been confirmed leaves nothing behind that could
  // be read as a live one.
  const screen = useCallback(() => captureInteractivePaneLog(terminalId, 0), [terminalId]);

  const refresh = useCallback(() => {
    if (cli) {
      const recent = captureInteractivePaneLog(terminalId, READBACK_LINES);
      const shown = cli === "claude" ? claudeShownModel(recent) : null;
      const now =
        cli === "codex" ? codexCurrentPick(recent) : claudeCurrentPick(recent, screen(), shown);
      if (now) mergeAgentModelPick(terminalId, now);
      if (shown) setAgentModelName(terminalId, shown.model, shown.name);
    }
    return agentModelPick(terminalId);
  }, [cli, screen, terminalId]);

  useEffect(() => {
    if (cli) loadAgentModels(projectName);
  }, [cli, projectName]);
  const openRefresh = useCallback(() => {
    loadAgentModels(projectName, MENU_LIST_FRESH_MS);
    return refresh();
  }, [projectName, refresh]);

  // The pane names Claude's level only in passing; the session's own transcript
  // records it on every turn, and keeps saying so for as long as the tab is open.
  useClaudeSessionLevel({
    terminalId,
    projectName,
    session: cli === "claude" ? session : null,
  });

  // Keep the button's label current without the menu being opened: re-read the
  // pane whenever it has printed something new, once the burst settles. A
  // model switched from inside the terminal, or a level Claude clamped on the
  // way to a new model, shows up here.
  useEffect(() => {
    if (!cli) return;
    let seen = -1;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const at = interactivePaneOutputAt(terminalId);
      if (at === seen) return;
      seen = at;
      clearTimeout(settle);
      settle = setTimeout(refresh, READBACK_SETTLE_MS);
    };
    tick();
    const timer = setInterval(tick, READBACK_POLL_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(settle);
    };
  }, [cli, terminalId, refresh]);

  const apply = useCallback(
    (want: Partial<ModelPick>) => {
      const target: ModelPick = { model: want.model ?? "", effort: want.effort ?? "" };
      if (!cli || (!target.model && !target.effort)) return;
      const run: ModelSwitchRun = {
        terminalId,
        target,
        submit: (text) => submitRef.current(text),
        screen,
      };
      void whileSwitching<unknown>(terminalId, cli, () => (cli === "claude" ? applyClaude(run) : applyCodex(run)));
    },
    [cli, screen, terminalId],
  );

  return { applying, apply, refresh: openRefresh, machine: machineOf(projectName) };
}
