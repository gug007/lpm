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
