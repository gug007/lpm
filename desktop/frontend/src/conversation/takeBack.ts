import type { ComposerHistoryEntry } from "../store/composerDrafts";
import { sendTerminalInput } from "../terminal-io";
import { screenRows, sleep, until } from "./agentScreen";
import { agentInput } from "./rewindScreen";

// Esc twice empties Claude's input box while it holds text. Ctrl+C would too,
// but it also arms quitting: one more and Claude exits.
const ESC = "\x1b";
const SECOND_ESC_MS = 100;
// Claude puts the prompt back as it stops, well inside this.
const RETURNS_MS = 1500;
// How Claude shows a long paste or an image in its input, numbered across the
// session, where lpm's prompt has its own numbering or the text itself.
const LABELS = /\[(?:Pasted text|Image) #\d+[^\]]*\]/g;

const bare = (text: string) => text.replace(LABELS, " ").split(/\s+/).filter(Boolean).join(" ");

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
export async function takeBackPrompt(terminalId: string, sent: ComposerHistoryEntry): Promise<ComposerHistoryEntry | null> {
  const back = await until(() => {
    const row = agentInput(screenRows(terminalId));
    return row !== null && showsSent(row, sent.text);
  }, RETURNS_MS);
  if (!back) return null;
  await sendTerminalInput(terminalId, ESC);
  await sleep(SECOND_ESC_MS);
  await sendTerminalInput(terminalId, ESC);
  return sent;
}
