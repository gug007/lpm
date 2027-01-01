import { create } from "zustand";
import { QuitApp } from "../bridge/commands";
import { toast } from "./notifications/toast";
import { plural } from "./projectArchive";
import { answerLabel, askingAgents, askingText, openAsking, type AskingAgent } from "./quitAsking";
import { longCommands, type LongCommand } from "./quitCommands";
import { runningServices, type ServicesPlace } from "./quitServices";
import { useAppStore } from "./store/app";
import { useGlobalAgentStatus } from "./store/globalAgentStatus";
import { useSettingsStore } from "./store/settings";
import {
  busyAgentPlaces,
  busyTotal,
  terminalsSurviveQuit,
  type BusyAgentPlace,
} from "./updateBusyAgents";

const WAITING_TOAST_ID = "quit-when-agents-finish";

/** How often a wait looks again at a command whose shell won't say it ended. */
const LOOK_AGAIN_MS = 5_000;

const MAX_LINE = 60;

/** What the waiting notice last said, so it's shown again only with news: agents
 *  change state far more often than its words do, and it may have been closed. */
let told = "";

interface QuitGuardState {
  /** Where agents are mid-task, while the dialog asks whether to end them. */
  asking: BusyAgentPlace[] | null;
  /** Those of them that wait for an answer, the longest first. */
  questions: AskingAgent[];
  /** The commands running beside them, as of the question or the wait. */
  commands: LongCommand[];
  /** The user chose to quit once the last of them is done. */
  waiting: boolean;
  /** Their terminals can keep running with lpm closed (the terminal host). */
  canKeep: boolean;
  /** The services running as of the question. */
  services: ServicesPlace[];
}

export const useQuitGuard = create<QuitGuardState>(() => ({
  asking: null,
  questions: [],
  commands: [],
  waiting: false,
  canKeep: false,
  services: [],
}));

export function busyPlacesNow(): BusyAgentPlace[] {
  return busyAgentPlaces(useAppStore.getState().projects, useGlobalAgentStatus.getState().entries);
}

function questionsNow(): AskingAgent[] {
  return askingAgents(useAppStore.getState().projects, useGlobalAgentStatus.getState().entries);
}

/** Whether quitting now would cut off an agent or a command. */
export async function quitNeedsAsking(): Promise<boolean> {
  return busyPlacesNow().length > 0 || (await longCommands()).length > 0;
}

export function waitingText(places: BusyAgentPlace[], commands: LongCommand[] = []): string {
  const agents = busyTotal(places);
  if (agents + commands.length === 1) return `lpm quits when the ${agents ? "agent" : "command"} finishes`;
  const parts = [agents && plural(agents, "agent"), commands.length && plural(commands.length, "command")];
  return `lpm quits when ${parts.filter(Boolean).join(" and ")} finish`;
}

/** "npm run dev in saas-app is still running.", for a wait on that alone. */
function commandText(places: BusyAgentPlace[], commands: LongCommand[]): string | undefined {
  if (places.length > 0 || commands.length !== 1) return undefined;
  const [{ command, place }] = commands;
  const line = command.length > MAX_LINE ? `${command.slice(0, MAX_LINE - 1)}…` : command;
  return `${line} in ${place} is still running.`;
}

/** The choice about services on its way to the settings, which quitting reads. */
let choosing: Promise<void> | null = null;

/** Whether quitting stops the services too, from now on. */
export function stopServicesOnQuit(stop: boolean): void {
  const save = () => useSettingsStore.getState().update({ stopServicesOnQuit: stop });
  const mine = (choosing ?? Promise.resolve()).then(save).catch((err: unknown) => void toast.error(String(err)));
  choosing = mine;
  void mine.then(() => {
    if (choosing === mine) choosing = null;
  });
}

/** `keep` leaves the terminals the terminal host runs going after lpm quits. */
function quit(keep: boolean): void {
  if (choosing) return void choosing.then(() => quit(keep));
  QuitApp(keep).catch((err: unknown) => toast.error(String(err)));
}

/** Quit, unless agents are mid-task or commands have run for a while: ask first
 *  whether they carry on with lpm closed, or, where they can't, whether to end
 *  them. With nothing at work quitting stops every terminal, as it always has.
 *  Asked again while asking, quit at once, leaving them running where they can be. */
export function requestQuit(): void {
  if (useQuitGuard.getState().asking) return quitNow();
  void askOrQuit();
}

async function askOrQuit(): Promise<void> {
  const [commands, canKeep] = await Promise.all([longCommands(), terminalsSurviveQuit()]);
  const places = busyPlacesNow();
  if (places.length + commands.length === 0) return quit(false);
  const services = runningServices(useAppStore.getState().projects);
  useQuitGuard.setState({ asking: places, questions: questionsNow(), commands, canKeep, services });
}

/** Quit at once, leaving agents running where they can be. */
export function quitNow(): void {
  const keep = useQuitGuard.getState().canKeep;
  stopWaitingToQuit();
  useQuitGuard.setState({ asking: null });
  quit(keep);
}

/** Quit and end every terminal, agents included. */
export function quitStoppingEverything(): void {
  stopWaitingToQuit();
  useQuitGuard.setState({ asking: null });
  quit(false);
}

/** Leaves lpm open. A quit still waiting says so again, since its
 *  notice, where that is called off, may have been closed. */
export function cancelQuit(): void {
  useQuitGuard.setState({ asking: null });
  told = "";
  const places = busyPlacesNow();
  const { waiting, commands } = useQuitGuard.getState();
  if (waiting) showWaiting(places, commands);
}

/** Stays in lpm and puts an agent's question on screen. */
export function answerInstead(agent: AskingAgent): void {
  cancelQuit();
  void openAsking(agent);
}

export function quitWhenDone(): void {
  useQuitGuard.setState({ asking: null, waiting: true });
  showWaiting(busyPlacesNow(), useQuitGuard.getState().commands);
}

export function stopWaitingToQuit(): void {
  told = "";
  clearTimeout(lookAgain);
  toast.dismiss(WAITING_TOAST_ID);
  useQuitGuard.setState({ waiting: false, commands: [] });
}

let checking = false;
let changedSince = false;
let lookAgain: ReturnType<typeof setTimeout> | undefined;

/** While waiting: quit once nothing is at work, else keep the count current. */
export async function checkWaitingToQuit(): Promise<void> {
  if (!useQuitGuard.getState().waiting) return;
  changedSince = true;
  if (checking) return;
  checking = true;
  let commands: LongCommand[] = [];
  while (changedSince) {
    changedSince = false;
    commands = await longCommands();
  }
  checking = false;
  const { waiting, asking } = useQuitGuard.getState();
  if (!waiting) return;
  clearTimeout(lookAgain);
  if (commands.some((command) => !command.told)) {
    lookAgain = setTimeout(() => void checkWaitingToQuit(), LOOK_AGAIN_MS);
  }
  const places = busyPlacesNow();
  if (places.length + commands.length === 0) return quitNow();
  if (!asking) useQuitGuard.setState({ commands });
  showWaiting(places, commands);
}

function showWaiting(places: BusyAgentPlace[], commands: LongCommand[]): void {
  if (places.length + commands.length === 0) return;
  const asking = questionsNow();
  const title = waitingText(places, commands);
  const description = askingText(asking) ?? commandText(places, commands);
  const [first] = asking;
  const news = JSON.stringify([title, description, first?.project, first?.name, first?.terminalId]);
  if (news === told) return;
  told = news;
  const now = { label: "Quit now", onClick: quitNow };
  toast.loading(title, {
    id: WAITING_TOAST_ID,
    duration: Infinity,
    description,
    ...(first
      ? { action: { label: answerLabel(first), onClick: () => void openAsking(first), staysOpen: true }, actions: [now] }
      : { action: now }),
    cancel: { label: "Don't quit", onClick: stopWaitingToQuit },
  });
}
