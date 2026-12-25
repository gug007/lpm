import { create } from "zustand";
import { QuitApp } from "../bridge/commands";
import { toast } from "./notifications/toast";
import { answerLabel, askingAgents, askingText, openAsking } from "./quitAsking";
import { useAppStore } from "./store/app";
import { useGlobalAgentStatus } from "./store/globalAgentStatus";
import {
  busyAgentPlaces,
  busyTotal,
  terminalsSurviveQuit,
  type BusyAgentPlace,
} from "./updateBusyAgents";

const WAITING_TOAST_ID = "quit-when-agents-finish";

/** What the waiting notice last said, so it's shown again only with news: agents
 *  change state far more often than its words do, and it may have been closed. */
let told = "";

interface QuitGuardState {
  /** Where agents are mid-task, while the dialog asks whether to end them. */
  asking: BusyAgentPlace[] | null;
  /** The user chose to quit once the last of them is done. */
  waiting: boolean;
  /** Their terminals can keep running with lpm closed (the terminal host). */
  canKeep: boolean;
}

export const useQuitGuard = create<QuitGuardState>(() => ({ asking: null, waiting: false, canKeep: false }));

export function busyPlacesNow(): BusyAgentPlace[] {
  return busyAgentPlaces(useAppStore.getState().projects, useGlobalAgentStatus.getState().entries);
}

export function waitingText(places: BusyAgentPlace[]): string {
  const total = busyTotal(places);
  return total === 1 ? "lpm quits when the agent finishes" : `lpm quits when ${total} agents finish`;
}

/** `keep` leaves the terminals the terminal host runs going after lpm quits. */
function quit(keep: boolean): void {
  QuitApp(keep).catch((err: unknown) => toast.error(String(err)));
}

/** Quit, unless agents are mid-task: ask first whether they keep working with
 *  lpm closed, or, where they can't, whether to end them. With nothing at work
 *  quitting stops every terminal, as it always has. Asked again while asking,
 *  quit at once, leaving them running where they can be. */
export function requestQuit(): void {
  if (useQuitGuard.getState().asking) return quitNow();
  const places = busyPlacesNow();
  if (places.length === 0) return quit(false);
  void terminalsSurviveQuit().then((canKeep) => useQuitGuard.setState({ asking: places, canKeep }));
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

/** Leaves lpm open. A quit still waiting for agents says so again, since its
 *  notice, where that is called off, may have been closed. */
export function cancelQuit(): void {
  useQuitGuard.setState({ asking: null });
  told = "";
  const places = busyPlacesNow();
  if (useQuitGuard.getState().waiting && places.length > 0) showWaiting(places);
}

export function quitWhenAgentsFinish(): void {
  useQuitGuard.setState({ asking: null, waiting: true });
  showWaiting(busyPlacesNow());
}

export function stopWaitingToQuit(): void {
  told = "";
  toast.dismiss(WAITING_TOAST_ID);
  useQuitGuard.setState({ waiting: false });
}

/** While waiting: quit once nothing is mid-task, else keep the count current. */
export function checkWaitingToQuit(): void {
  if (!useQuitGuard.getState().waiting) return;
  const places = busyPlacesNow();
  if (places.length === 0) quitNow();
  else showWaiting(places);
}

function showWaiting(places: BusyAgentPlace[]): void {
  const asking = askingAgents(useAppStore.getState().projects, useGlobalAgentStatus.getState().entries);
  const title = waitingText(places);
  const description = askingText(asking);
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
