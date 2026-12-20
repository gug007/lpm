import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "../notifications/toast";
import { claudeCurrentPick, claudeRefusals, claudeShownModel, claudeSwitchConfirm } from "../claudeReadback";
import { answerAgentDialog, readAgentDialog } from "../agentDialogScreen";
import {
  claudeSwitchCommand,
  codexCurrentPick,
  switchEffectiveEffort,
  ULTRACODE_OFF,
  type ModelPick,
  type SwitchableCLI,
} from "../agentModelSwitch";
import {
  captureInteractivePaneLog,
  interactivePaneOutputAt,
} from "../components/InteractivePane";
import {
  agentModelPick,
  mergeAgentModelPick,
  setAgentModelName,
  setAgentModelPick,
} from "../store/agentModelPicks";
import type { AgentSessionRef } from "../agentSession";
import { loadAgentModels, machineOf } from "../agentModelCatalogLoad";
import { applyCodex } from "./codexModelSwitch";
import { submitWhenFree, waitFor, type ModelSwitchRun } from "./modelSwitchRun";
import { useClaudeSessionLevel } from "./useClaudeSessionLevel";

// How long to give Claude to reject a level or model it won't take. Its usage
// line is printed as soon as the command runs, so this only has to outlast one
// redraw — and it sits between the two commands of a both-halves pick, so it is
// kept short.
const CLAUDE_REFUSAL_MS = 1200;
// How long Claude has to close its "Switch model?" question once it's answered.
const CLAUDE_CONFIRM_MS = 2000;
// How far back a readback looks for what the agent runs. Claude's statements of
// its level — the welcome banner, an "/effort" confirmation, the chip that
// follows one — all scroll off the viewport; Codex keeps its own status line
// live, so for it the viewport alone would do.
const READBACK_LINES = 200;
// The pane is re-read when its output stamp moves, checked this often; a burst
// of output is collapsed into one read after it goes quiet.
const READBACK_POLL_MS = 500;
const READBACK_SETTLE_MS = 300;

// Terminals with a switch in flight, and the narrower set whose agent currently
// has a picker open under lpm's control. Both are module-level, not component
// state: a switch must finish (or back itself out) even if the composer unmounts
// under it — the composer is keyed by terminal, so merely clicking another tab
// would otherwise abandon Codex's picker open.
const busy = new Set<string>();
const driving = new Set<string>();

/** True while lpm has this terminal's agent in a picker, so a prompt sent now
 *  would land there instead of reaching the agent. Only Codex is ever driven
 *  this way; Claude's switch is plain commands and blocks nothing. */
export function isSwitchingModel(terminalId: string): boolean {
  return driving.has(terminalId);
}

/** True, having said so, while a switch has the agent's picker open: a prompt
 *  is kept back for another try. */
export function heldBySwitch(terminalId: string): boolean {
  if (!isSwitchingModel(terminalId)) return false;
  toast.error("Switching model — try again in a moment.");
  return true;
}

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
  const [applying, setApplying] = useState(false);
  // Only the spinner is tied to this component's life. The switch itself is
  // tracked in the module sets above, so unmounting mid-walk stops the UI
  // updating without stranding the terminal in a half-driven picker.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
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
      if (busy.has(terminalId)) return;
      const run: ModelSwitchRun = {
        terminalId,
        target,
        submit: (text) => submitRef.current(text),
        screen,
      };
      busy.add(terminalId);
      setApplying(true);
      if (cli === "codex") driving.add(terminalId);
      void (cli === "claude" ? applyClaude(run) : applyCodex(run)).finally(() => {
        busy.delete(terminalId);
        driving.delete(terminalId);
        if (mounted.current) setApplying(false);
      });
    },
    [cli, screen, terminalId],
  );

  return { applying, apply, refresh: openRefresh, machine: machineOf(projectName) };
}

// Mid-conversation Claude asks before it switches models. The model picked in
// lpm's menu is that answer, so the switch goes ahead as it does on a fresh
// session, and the level picked with it follows.
async function confirmSwitch(run: ModelSwitchRun): Promise<boolean> {
  const dialog = readAgentDialog(run.terminalId);
  const yes = claudeSwitchConfirm(dialog);
  if (!dialog || !yes || (await answerAgentDialog(run.terminalId, dialog, yes)) !== "sent") return false;
  const closed = await waitFor(
    () => (claudeSwitchConfirm(readAgentDialog(run.terminalId)) ? null : true),
    CLAUDE_CONFIRM_MS,
  );
  return closed === true;
}

// Claude Code takes the switch as plain slash commands, so there is nothing to
// drive — but a pick that sets both halves is two of them, and the composer's
// delivery path refuses a second while the first is still in flight. So they go
// one after the other, each waiting for the pane to take it. A command that
// draws no complaint is taken at its word here; the readback that polls the pane
// then corrects the label from what Claude actually printed.
async function applyClaude(run: ModelSwitchRun): Promise<void> {
  const { target } = run;
  const landed: Partial<ModelPick> = {};
  for (const kind of ["model", "effort"] as const) {
    const value = target[kind];
    if (!value) continue;
    // Each command is checked for its own refusal before the next one goes, so
    // a level Claude won't take can't discredit the model it just accepted —
    // and only what survived is remembered, which needs no undo.
    const refusalsBefore = claudeRefusals(run.screen());
    const delivery = await submitWhenFree(run, claudeSwitchCommand(kind, value));
    if (delivery !== "sent") {
      if (delivery === "busy") {
        toast.error(`Couldn't send /${kind} — the terminal is still busy.`);
      }
      break;
    }
    const answer = await waitFor<"refused" | "asks">(() => {
      if (claudeRefusals(run.screen()) > refusalsBefore) return "refused";
      return claudeSwitchConfirm(readAgentDialog(run.terminalId)) ? "asks" : null;
    }, CLAUDE_REFUSAL_MS);
    if (answer === "refused") {
      toast.error(`Claude wouldn't take ${kind} "${value}" — see the terminal for what it offers.`);
      break;
    }
    if (answer === "asks" && !(await confirmSwitch(run))) {
      toast.error("Claude is asking whether to switch models — answer it in the terminal.");
      break;
    }
    landed[kind] = value;
  }
  if (!landed.model && !landed.effort) return;
  // A model switch carries the old level along with it, and Claude silently
  // clamps one the new model doesn't take (Haiku has no "ultracode") without
  // saying what it clamped to — so a level the new model can't run is dropped
  // rather than reported as what the session is on.
  // Leaving Ultracode keeps the level it ran at, which only Claude's answer
  // names, so the readback's level stands rather than a level guessed here.
  const prev = agentModelPick(run.terminalId);
  const model = landed.model || prev.model;
  const effort = landed.effort === ULTRACODE_OFF ? prev.effort : landed.effort || prev.effort;
  setAgentModelPick(run.terminalId, {
    model,
    effort: switchEffectiveEffort("claude", model, effort),
  });
}
