import { answerAgentDialog, readAgentDialog } from "../agentDialogScreen";
import { claudeSwitchCommand, switchEffectiveEffort, ULTRACODE, ULTRACODE_OFF, type ModelPick } from "../agentModelSwitch";
import { claudeRefusals, claudeSaidLast, claudeSwitchConfirm, claudeUltracodeMark } from "../claudeReadback";
import { deliveryRunning } from "../components/terminal/deliveries";
import { toast } from "../notifications/toast";
import { agentModelPick, setAgentModelPick } from "../store/agentModelPicks";
import { noteClaudeSwitch } from "../store/claudeLevelSet";
import { sessionLive, submitWhenFree, waitFor, type ModelSwitchRun } from "./modelSwitchRun";

// How long a command may take to be typed and entered, which goes on after submit
// returns, and for seconds on a busy computer or a far one.
const DELIVERY_MS = 10_000;
// How long to give Claude to reject a level or model it won't take. Its usage
// line is printed as soon as the command runs, so this only has to outlast one
// redraw — and it sits between the two commands of a both-halves pick, so it is
// kept short.
const CLAUDE_REFUSAL_MS = 1200;
// How long Claude has to close its "Switch model?" question once it's answered.
const CLAUDE_CONFIRM_MS = 2000;
// How long a slow Claude has to ask it once the look for a refusal is over.
const LATE_QUESTION_MS = 3000;

const ANSWER_THERE = "Claude is asking whether to switch models — answer it in the terminal.";

const asks = (run: ModelSwitchRun): boolean => claudeSwitchConfirm(readAgentDialog(run.terminalId)) !== null;

// Mid-conversation Claude asks before it switches models. The model picked in
// lpm's menu is that answer, so the switch goes ahead as it does on a fresh
// session, and the level picked with it follows.
async function confirmSwitch(run: ModelSwitchRun): Promise<boolean> {
  const dialog = readAgentDialog(run.terminalId);
  const yes = claudeSwitchConfirm(dialog);
  if (!dialog || !yes || (await answerAgentDialog(run.terminalId, dialog, yes)) !== "sent") return false;
  const closed = await waitFor(() => (asks(run) ? null : true), CLAUDE_CONFIRM_MS);
  return closed === true;
}

// Where the run doesn't ask for Claude's word, only the question stands in the way.
async function unasked(run: ModelSwitchRun, kind: keyof ModelPick, value: string): Promise<boolean> {
  if (kind !== "model") return true;
  await waitFor(() => (asks(run) || claudeSaidLast(run.screen(), kind, value) ? true : null), LATE_QUESTION_MS);
  return !asks(run);
}

// A slow Claude can ask only now, and says nothing more until it is answered.
async function confirmed(run: ModelSwitchRun, kind: keyof ModelPick, value: string): Promise<boolean> {
  const took = () => (run.confirm ? run.confirm(kind, value) : unasked(run, kind, value));
  if (await took()) return true;
  if (!asks(run)) return false;
  if (await confirmSwitch(run)) return took();
  toast.error(ANSWER_THERE);
  return false;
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
    // Claude's time to answer starts once it has the command.
    const typing = () => deliveryRunning(run.terminalId) && sessionLive(run.terminalId);
    await waitFor(() => (typing() ? null : true), DELIVERY_MS);
    const answer = await waitFor<"refused" | "asks">(() => {
      if (claudeRefusals(run.screen()) > refusalsBefore) return "refused";
      return asks(run) ? "asks" : null;
    }, CLAUDE_REFUSAL_MS);
    if (answer === "refused") {
      toast.error(`Claude wouldn't take ${kind} "${value}" — see the terminal for what it offers.`);
      break;
    }
    if (answer === "asks" && !(await confirmSwitch(run))) {
      toast.error(ANSWER_THERE);
      break;
    }
    if (!(await confirmed(run, kind, value))) break;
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
