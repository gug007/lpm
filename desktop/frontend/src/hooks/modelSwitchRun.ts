import {
  hasInteractivePaneSession,
  isInteractivePaneSessionDead,
} from "../components/InteractivePane";
import type { ModelPick } from "../agentModelSwitch";
import { toast } from "../notifications/toast";
import { readAgentDialog } from "../agentDialogScreen";

// Both CLIs answer a keystroke with a redraw, so every wait in a switch is "poll
// the pane until it says what we expect".
const POLL_MS = 60;
// How long a queued slash command waits for the pane to finish delivering the
// one before it. A short single-line command clears in well under a second.
const SUBMIT_FREE_MS = 4000;

/** One model switch on its way through a terminal. */
export interface ModelSwitchRun {
  terminalId: string;
  target: ModelPick;
  submit: (text: string) => boolean;
  screen: () => string;
  /** Whether the CLI says it took this half. Without it a command that draws no
   *  complaint is taken at its word. */
  confirm?: (half: keyof ModelPick, value: string) => Promise<boolean>;
  /** Hears why it stopped, in place of a toast here. */
  fail?: (why: string) => void;
}

export function tellWhy(run: ModelSwitchRun, why: string): void {
  if (run.fail) run.fail(why);
  else toast.error(why);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** How a command fared on its way to the terminal: delivered, refused by a
 *  terminal that is gone or by a question on its screen (the composer's submit
 *  has already said so), or never taken because the pane stayed busy for the
 *  whole window. */
export type Delivery = "sent" | "gone" | "asks" | "busy";

/** Whether the terminal is still there to take a command. */
export const sessionLive = (terminalId: string): boolean =>
  hasInteractivePaneSession(terminalId) && !isInteractivePaneSessionDead(terminalId);

// The composer's submit refuses while a previous delivery is still running, and
// that is a transient "not yet", not a failure — so a command waits its turn
// rather than being dropped. The other reasons it refuses — a dead session, or
// no session at all, or a question on screen that waits on the user — don't
// clear by themselves, and the composer warns the user on *every* attempt, so
// retrying those would be both pointless and a stream of identical toasts.
export function submitWhenFree(run: ModelSwitchRun, text: string): Promise<Delivery> {
  return waitFor<Delivery>(() => {
    if (run.submit(text)) return "sent";
    if (!sessionLive(run.terminalId)) return "gone";
    return readAgentDialog(run.terminalId) ? "asks" : null;
  }, SUBMIT_FREE_MS).then((result) => result ?? "busy");
}

export async function waitFor<T>(read: () => T | null, timeout: number): Promise<T | null> {
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = read();
    if (value !== null) return value;
    if (Date.now() >= deadline) return null;
    await sleep(POLL_MS);
  }
}
