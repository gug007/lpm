import type { ComposerHistoryEntry } from "../store/composerDrafts";
import { sendTerminalInput } from "../terminal-io";
import { heldInput, sleep, until } from "./agentScreen";
import { bare } from "./rewindScreen";

// Esc twice empties Claude's input box while it holds text. Ctrl+C would too,
// but it also arms quitting: one more and Claude exits.
const ESC = "\x1b";
const SECOND_ESC_MS = 100;
// Claude puts the prompt back as it stops, well inside this.
const RETURNS_MS = 1500;

/** Whether the first row of Claude's input box is the start of `prompt`. */
export function showsSent(row: string, prompt: string): boolean {
  return bare(prompt).startsWith(bare(row));
}

/** Whether the chat's prompt `shown` is `sent`: the chat leaves out the marks
 *  where images were, and ends one too long to keep whole with "…". */
export function samePrompt(shown: string, sent: string): boolean {
  const said = bare(shown);
  const whole = bare(sent);
  return said.endsWith("…") ? whole.startsWith(said.slice(0, -1).trimEnd()) : said === whole;
}

// The tab's chat, told what Claude handed back; null once another prompt went out.
type HandedBack = (text: string | null) => void;
const handedBack = new Map<string, HandedBack>();

export function subscribeHandedBack(terminalId: string, cb: HandedBack): () => void {
  handedBack.set(terminalId, cb);
  return () => {
    if (handedBack.get(terminalId) === cb) handedBack.delete(terminalId);
  };
}

export function noteHandedBack(terminalId: string, text: string | null): void {
  handedBack.get(terminalId)?.(text);
}

/** Claude Code stopped before it answers puts the prompt back in its input box,
 *  behind the chat, where the next message would be added to it. When that is
 *  `sent`, the prompt this composer sent, it comes out of the box and is
 *  returned to go in the composer, whole, as a rewound prompt does. */
export const takeBackPrompt = (terminalId: string, sent: ComposerHistoryEntry) => takeBack(terminalId, [sent]);

/** The same for whichever of `sent` Claude puts back, the latest first. */
export async function takeBack<T extends { text: string }>(terminalId: string, sent: T[]): Promise<T | null> {
  const back = await until(() => {
    const row = heldInput(terminalId);
    return row !== null && sent.findLast((entry) => showsSent(row, entry.text));
  }, RETURNS_MS);
  if (!back) return null;
  await sendTerminalInput(terminalId, ESC);
  await sleep(SECOND_ESC_MS);
  await sendTerminalInput(terminalId, ESC);
  return back;
}
