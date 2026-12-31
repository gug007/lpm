import { AnswerTabRequest } from "../bridge/commands";
import { EventsOn } from "../bridge/runtime";
import { menuCommit, ultracodeOff } from "./agentModelMenu";
import { readAgentModel } from "./agentModelReadback";
import {
  effortLabel,
  modelLabel,
  switchableCLI,
  switchEfforts,
  switchModelsWith,
  ULTRACODE,
  type ModelPick,
  type SwitchableCLI,
} from "./agentModelSwitch";
import { loadAgentModels } from "./agentModelCatalogLoad";
import { machineOf } from "./peer/markers";
import { readAgentDialog } from "./agentDialogScreen";
import { agentLabel } from "./aiLimit";
import { captureInteractivePaneLog } from "./components/InteractivePane";
import { openPanelEsc } from "./conversation/heldFromPanel";
import { applyClaude } from "./hooks/claudeModelSwitch";
import { applyCodex } from "./hooks/codexModelSwitch";
import { whileSwitching } from "./hooks/modelSwitchLock";
import { sessionLive, waitFor, type ModelSwitchRun } from "./hooks/modelSwitchRun";
import { recentModels, rememberModel, splitModels } from "./modelSwitchRecents";
import { agentModelName, agentModelPick } from "./store/agentModelPicks";
import { sendToTerminal, terminalTarget } from "./store/terminalTargets";
import type { AIModelOption } from "./types";

// How long a project a phone's request just opened has to bring its terminals up.
const ATTACH_MS = 4000;
// Opening the menu asks the CLI's computer for its list again past this age.
const MENU_LIST_FRESH_MS = 30_000;

/** A phone asks what a chat's agent runs on, or, with `pick`, points it at another
 *  model or level. */
export interface ChatModelAsk {
  project: string;
  terminalId: string;
  pick?: Partial<ModelPick>;
}

interface ChatModelOption {
  value: string;
  label: string;
}

/** The composer's model menu as a phone shows it: the models it leads with and
 *  the rest, and the levels of the one that runs. */
export interface ChatModel {
  cli: SwitchableCLI;
  model: string;
  effort: string;
  label: string;
  effortLabel: string;
  models: ChatModelOption[];
  more: ChatModelOption[];
  efforts: ChatModelOption[];
}

export type ChatModelAnswer = { ok: true; model: ChatModel } | { ok: false; error: string };

const no = (error: string): ChatModelAnswer => ({ ok: false, error });

function describe(cli: SwitchableCLI, project: string, terminalId: string, pick: ModelPick): ChatModel {
  const name = cli === "claude" ? agentModelName(terminalId, pick.model) : "";
  const { top, rest } = splitModels(switchModelsWith(cli, machineOf(project), pick.model, name), pick.model, recentModels(cli));
  const label = pick.model ? name || modelLabel(cli, pick.model) : "";
  const option = (m: AIModelOption) => ({ value: m.value, label: m.value === pick.model ? label : m.label });
  return {
    cli,
    ...pick,
    label,
    effortLabel: pick.effort ? effortLabel(cli, pick.model, pick.effort) : "",
    models: top.map(option),
    more: rest.map(option),
    efforts: pick.model ? switchEfforts(cli, pick.model).map(({ value, label }) => ({ value, label })) : [],
  };
}

/** What the menu sends for a tap: another model keeps the level that runs when it
 *  takes it, and Ultracode tapped while it's on goes off. */
export function tapCommit(cli: SwitchableCLI, now: ModelPick, tap: Partial<ModelPick>): Partial<ModelPick> | null {
  if (tap.model) {
    const keeps = switchEfforts(cli, tap.model).some((e) => e.value === now.effort);
    return menuCommit({ model: tap.model, effort: keeps ? now.effort : "" }, now);
  }
  const off = tap.effort === ULTRACODE.value && now.effort === ULTRACODE.value;
  return menuCommit({ model: now.model, effort: off ? ultracodeOff(true) : (tap.effort ?? "") }, now);
}

async function switchTo(
  { project, terminalId }: ChatModelAsk,
  cli: SwitchableCLI,
  want: Partial<ModelPick>,
): Promise<string | null> {
  let why = "";
  const run: ModelSwitchRun = {
    terminalId,
    target: { model: want.model ?? "", effort: want.effort ?? "" },
    submit: (text) => sendToTerminal(project, terminalId, text),
    screen: () => captureInteractivePaneLog(terminalId, 0),
    fail: (said) => (why = said),
  };
  const done = await whileSwitching(terminalId, cli, async () => {
    if (cli === "codex") return applyCodex(run);
    const landed = await applyClaude(run);
    return (!want.model || !!landed.model) && (!want.effort || !!landed.effort);
  });
  if (done === null) return "Switching model — try again in a moment.";
  return done ? null : why || `${agentLabel(cli)} didn't take the switch. Check the terminal.`;
}

export async function answerChatModel(asked: ChatModelAsk): Promise<ChatModelAnswer> {
  const { project, terminalId, pick: tap } = asked;
  await waitFor(() => (terminalTarget(terminalId) && sessionLive(terminalId) ? true : null), ATTACH_MS);
  const target = terminalTarget(terminalId);
  const cli = switchableCLI(target?.agent as Parameters<typeof switchableCLI>[0]);
  if (!target || !cli || target.ended || !sessionLive(terminalId)) return no("The agent isn't running in this tab.");
  loadAgentModels(project, MENU_LIST_FRESH_MS);
  const now = await readAgentModel(project, terminalId, cli, target.chat ?? null);
  if (!tap) return { ok: true, model: describe(cli, project, terminalId, now) };
  const want = tapCommit(cli, now, tap);
  if (want) {
    if (readAgentDialog(terminalId) || openPanelEsc(terminalId, cli)) {
      return no(`${agentLabel(cli)} is showing something else right now. Answer or close it, then switch the model.`);
    }
    const why = await switchTo(asked, cli, want);
    if (why) return no(why);
    if (want.model) rememberModel(cli, want.model);
  }
  return { ok: true, model: describe(cli, project, terminalId, agentModelPick(terminalId)) };
}

// A phone waits for the answer (remote/chat_model.rs).
export function answerChatModels(): () => void {
  return EventsOn("chat-model-request", (asked: ChatModelAsk & { request: number }) => {
    answerChatModel(asked)
      .catch(() => no(asked.pick ? "Couldn't switch the model." : ""))
      .then((answer) => AnswerTabRequest(asked.request, answer))
      .catch(() => {});
  });
}
