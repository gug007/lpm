import { typeAgain } from "../store/terminalTargets";
import { sendTerminalInput } from "../terminal-io";
import { heldInput, heldInputText, isDelivering, screenRows, sleep, until } from "./agentScreen";
import type { SentPrompt } from "./pending";
import { showsHistory, showsInput } from "./rewindScreen";

const UP = "\x1b[A";
const DOWN = "\x1b[B";
const SET_ASIDE = "\x13";
// A line at a time, then the break before it. Esc would stop the turn, even with
// words in the box.
const CLEAR = "\x15".repeat(40);
const SHOWS_MS = 1000;
const DRAWS_MS = 80;
const CLEARS_MS = 1500;
const DELIVERS_MS = 15_000;

/** "read": Claude has it already. "mixed": it waits together with messages lpm
 *  doesn't know, which can't be told apart. "covered": something else is on
 *  Claude's screen where its queue would come back. */
export type QueuedTaken = "taken" | "read" | "mixed" | "covered";

const LABEL = /\[(Pasted text|Image) #\d+[^\]]*\]/g;
const packed = (text: string) => text.replace(/\s+/g, "");
const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether `held`, what Claude's box shows, is `queued` one under another: a
 *  picture is a label there, and so is a long paste. */
export function holdsQueued(held: string, queued: SentPrompt[]): boolean {
  const shown = held
    .replace(LABEL, (_, kind) => (kind === "Image" ? "" : "\0"))
    .split("\0")
    .map((words) => literal(packed(words)))
    .join(".+");
  const sent = queued.map(({ text }) => packed(text.replace(LABEL, ""))).join("");
  return new RegExp(`^${shown}$`, "su").test(sent);
}

async function clear(terminalId: string): Promise<boolean> {
  const end = Date.now() + CLEARS_MS;
  while (heldInput(terminalId) !== null && Date.now() < end) {
    await sendTerminalInput(terminalId, CLEAR);
    await until(() => heldInput(terminalId) === null, 200);
  }
  return heldInput(terminalId) === null;
}

/**
 * Takes `queued[at]` out of what waits for Claude Code's next step. ↑ brings the
 * whole queue back into its input box, behind the chat, so the others are typed
 * in again, in their order. The phone's twin is src-tauri/src/remote/take_back.rs.
 */
export async function takeBackQueued(terminalId: string, queued: SentPrompt[], at: number): Promise<QueuedTaken> {
  const typed = () => !isDelivering(terminalId);
  if (!(await until(typed, DELIVERS_MS)) || !showsInput(screenRows(terminalId))) return "covered";
  if (heldInput(terminalId) !== null) {
    await sendTerminalInput(terminalId, SET_ASIDE);
    if (!(await until(() => heldInput(terminalId) === null, SHOWS_MS))) return "covered";
  }
  await sendTerminalInput(terminalId, UP);
  const back = await until(() => heldInput(terminalId), SHOWS_MS);
  if (back === null) return "read";
  await sleep(DRAWS_MS);
  // With nothing queued, ↑ goes to the prompts sent before.
  if (showsHistory(screenRows(terminalId))) {
    await sendTerminalInput(terminalId, DOWN);
    if (!(await until(() => heldInput(terminalId) === null, SHOWS_MS))) await clear(terminalId);
    return "read";
  }
  if (!holdsQueued(heldInputText(terminalId), queued)) {
    await sendTerminalInput(terminalId, "\r");
    return "mixed";
  }
  if (!(await clear(terminalId))) return "covered";
  for (const [i, { text, parts }] of queued.entries()) {
    if (i === at) continue;
    if (typeAgain(terminalId, parts ?? text)) await until(typed, DELIVERS_MS);
  }
  return "taken";
}
