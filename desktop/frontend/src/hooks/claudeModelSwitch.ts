import { answerAgentDialog, readAgentDialog } from "../agentDialogScreen";
import { claudeSwitchCommand, switchEffectiveEffort, ULTRACODE, ULTRACODE_OFF, type ModelPick } from "../agentModelSwitch";
import { claudeRefusals, claudeSwitchConfirm, claudeUltracodeMark } from "../claudeReadback";
import { toast } from "../notifications/toast";
import { agentModelPick, setAgentModelPick } from "../store/agentModelPicks";
import { noteClaudeSwitch } from "../store/claudeLevelSet";
import { submitWhenFree, waitFor, type ModelSwitchRun } from "./modelSwitchRun";

// How long to give Claude to reject a level or model it won't take. Its usage
// line is printed as soon as the command runs, so this only has to outlast one
// redraw — and it sits between the two commands of a both-halves pick, so it is
// kept short.
const CLAUDE_REFUSAL_MS = 1200;
// How long Claude has to close its "Switch model?" question once it's answered.
const CLAUDE_CONFIRM_MS = 2000;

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
// then corrects the label from what Claude actually printed. Hands back what landed.
export async function applyClaude(run: ModelSwitchRun): Promise<Partial<ModelPick>> {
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
    if (run.confirm && !(await run.confirm(kind, value))) break;
    landed[kind] = value;
    // Ultracode leaves the level where it was.
    if (!value.startsWith(ULTRACODE.value)) noteClaudeSwitch(run.terminalId, kind, value);
  }
  if (!landed.model && !landed.effort) return landed;
  // A model switch carries the old level along with it, and Claude silently
  // clamps one the new model doesn't take (Haiku has no "ultracode") without
  // saying what it clamped to — so a level the new model can't run is dropped
  // rather than reported as what the session is on.
  // Leaving Ultracode keeps the level it ran at, which only Claude's answer
  // names, so the readback's level stands rather than a level guessed here.
  const prev = agentModelPick(run.terminalId);
  const model = landed.model || prev.model;
  const level = landed.effort === ULTRACODE_OFF ? prev.effort : landed.effort || prev.effort;
  // Ultracode stays on through a change of level. The readback has read the pane by
  // now, and reads it again only once something else is printed.
  const effort = claudeUltracodeMark(run.screen()) ? ULTRACODE.value : level;
  setAgentModelPick(run.terminalId, {
    model,
    effort: switchEffectiveEffort("claude", model, effort),
  });
  return landed;
}
