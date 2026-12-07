import { stopAgent } from "../agentStop";
import { sendTerminalInput } from "../terminal-io";
import { screenRows, sleep, until } from "./agentScreen";
import { rewindAgent, rewindPlan } from "./rewind";
import { agentInput } from "./rewindScreen";
import { showsSent } from "./takeBack";
import type { ConversationItem, PromptItem } from "./types";

const ESC = "\x1b";
// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC_MS = 100;
const EMPTIES_MS = 1000;
// A stopped turn ends once its pane has been quiet 2s (agentturn.rs).
const STOP_AGAIN_MS = 4000;
const STOPS_MS = 15_000;

/** Stops the turn as Esc does, once more if it goes on, and waits for it to end. */
async function stopTurn(terminalId: string, working: () => boolean): Promise<void> {
  if (!working()) return;
  stopAgent(terminalId);
  if (await until(() => !working(), STOP_AGAIN_MS)) return;
  stopAgent(terminalId);
  if (!(await until(() => !working(), STOPS_MS - STOP_AGAIN_MS))) {
    throw new Error("Claude didn't stop. Check the terminal.");
  }
}

/** Empties Claude's input box, where /rewind would be typed after what it holds;
 *  returns its first row. */
async function emptyInput(terminalId: string): Promise<string | null> {
  const rows = () => screenRows(terminalId);
  const held = agentInput(rows());
  if (held === null) return null;
  await sendTerminalInput(terminalId, ESC);
  await sleep(SECOND_ESC_MS);
  await sendTerminalInput(terminalId, ESC);
  if (!(await until(() => agentInput(rows()) === null, EMPTIES_MS))) {
    throw new Error("Claude's input still holds text. Check the terminal.");
  }
  return held;
}

/** Takes Claude back to before prompt `id`, for an edited copy sent next to
 *  take its place, stopping a turn in progress first. `items` is read once the
 *  turn is over. `code` restores the files too. Throws with what went wrong.
 *  The phone's twin is src-tauri/src/remote/rewind.rs. */
export async function rewindForResend(
  terminalId: string,
  id: string,
  code: boolean,
  items: () => ConversationItem[],
  working: () => boolean,
): Promise<void> {
  await stopTurn(terminalId, working);
  const back = await emptyInput(terminalId);
  const all = items();
  const newest = all.findLast((item): item is PromptItem => item.kind === "prompt");
  // Stopped before it answered, Claude lets go of its newest prompt, which then
  // isn't in its rewind list.
  const gone = back !== null && newest && showsSent(back, newest.text) ? newest.id : null;
  if (gone === id) return;
  const plan = rewindPlan(gone ? all.filter((item) => item.id !== gone) : all, id);
  if (!plan) throw new Error("That prompt isn't in the conversation anymore.");
  await rewindAgent(terminalId, plan, code);
  await until(() => agentInput(screenRows(terminalId)) === null, EMPTIES_MS);
}
