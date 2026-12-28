import type { ComposerHistoryEntry } from "../store/composerDrafts";
import { heldInput, until } from "./agentScreen";
import { emptyBox } from "./emptyBox";
import { bare } from "./rewindScreen";

// Claude puts the prompt back as it stops, well inside this. The stop itself can
// take a busy computer longer.
const RETURNS_MS = 1500;
const LANDS_MS = 15_000;

/** How the stop goes that may hand a prompt back: still landing, landed, or no
 *  longer the last thing that happened, as another prompt went out. */
export type Stop = "landing" | "landed" | "past";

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
export const takeBackPrompt = (terminalId: string, sent: ComposerHistoryEntry, stop?: () => Stop) =>
  takeBack(terminalId, [sent], stop);

// The one look at a terminal's input box: the latest, as its stop may be the one
// that lands. Once it found the prompt no other looks, as the box shows it until
// it's emptied.
interface Look {
  found: boolean;
}
const looks = new Map<string, Look>();

/** The same for whichever of `sent` Claude puts back, the latest first. Null for
 *  all but one that ask on the same terminal at once. */
export async function takeBack<T extends { text: string }>(
  terminalId: string,
  sent: T[],
  stop: () => Stop = () => "landed",
): Promise<T | null> {
  if (looks.get(terminalId)?.found) return null;
  const look: Look = { found: false };
  looks.set(terminalId, look);
  const latest = () => looks.get(terminalId) === look;
  try {
    const back = await handedBackTo(terminalId, sent, () => (latest() ? stop() : "past"));
    if (!back || !latest()) return null;
    look.found = true;
    await emptyBox(terminalId, (row) => showsSent(row, back.text));
    return back;
  } finally {
    if (latest()) looks.delete(terminalId);
  }
}

async function handedBackTo<T extends { text: string }>(
  terminalId: string,
  sent: T[],
  stop: () => Stop,
): Promise<T | null> {
  let landing = Date.now();
  const back = await until(() => {
    const now = stop();
    if (now === "past") return "none";
    if (now === "landing") landing = Date.now();
    const row = heldInput(terminalId);
    const held = row !== null && sent.findLast((entry) => showsSent(row, entry.text));
    return held || (Date.now() - landing > RETURNS_MS && "none");
  }, LANDS_MS);
  return back === "none" ? null : back;
}
