import { isImagePath, unquotePastedPath } from "../composerValue";
import { isRootedPath } from "../path";
import type { ConversationItem, PromptItem } from "./types";

// A prompt sent to a tab that its conversation doesn't hold yet, as lpm Link
// shows one it sent.
export interface PendingPrompt {
  id: string;
  text: string;
  /** As it was delivered, when it carried pictures: its words and their paths. */
  parts?: string[];
  /** Epoch ms. */
  at: number;
  /** The newest settled entry the list had then, as `newestSettled` has it: only what came after can be this. */
  after?: string | null;
  /** Sent while the agent was busy with a turn: it takes it at its next step. */
  queued: boolean;
  /** Never showed up in the conversation: it didn't reach the agent. */
  failed?: boolean;
  /** A command whose panel is up in the agent's terminal. */
  panel?: boolean;
  /** A "!" command, which the conversation holds only once it has run. */
  shell?: boolean;
  /** Sent without scrolling: the reader stays where they are as it lands. */
  stay?: boolean;
  /** Sent by lpm once its time came: a reader who has scrolled away stays there. */
  later?: boolean;
}

// A path that starts a message has more slashes to come.
export const isCommand = (prompt: SentPrompt): boolean => /^\/[a-z][^\s/]*(?:\s|$)/i.test(prompt.text);

export type SentPrompt = Pick<PendingPrompt, "text" | "parts" | "later">;

type Listener = (sent: SentPrompt, stay: boolean) => void;
const listeners = new Map<string, Set<Listener>>();
type ReturnListener = (sent: SentPrompt) => void;
const returnListeners = new Map<string, Set<ReturnListener>>();

function listen<L>(to: Map<string, Set<L>>, terminalId: string, listener: L): () => void {
  let set = to.get(terminalId);
  if (!set) to.set(terminalId, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
    if (!set.size) to.delete(terminalId);
  };
}

const sending = { staying: false, due: false };

function sendAs<T>(mark: keyof typeof sending, deliver: () => T): T {
  sending[mark] = true;
  try {
    return deliver();
  } finally {
    sending[mark] = false;
  }
}

// Delivers a prompt that leaves the reader where they are in the chat. The
// delivery notes the prompt before it returns, so the mark covers that one alone.
export const sendWithoutScrolling = <T>(deliver: () => T): T => sendAs("staying", deliver);

/** Delivers a prompt that waited for its time, as `sendWithoutScrolling` does one of its own. */
export const sendWhenDue = <T>(deliver: () => T): T => sendAs("due", deliver);

function attachedImage(part: string): string | null {
  const trimmed = part.trim();
  const path = unquotePastedPath(trimmed).replace(/^'(.*)'$/s, "$1");
  return isImagePath(path) && isRootedPath(path) && (path !== trimmed || !/\s/.test(path)) ? path : null;
}

const joined = (parts: string[]) => parts.join("").replace(/[ \t]{2,}/g, " ").trim();

// A prompt as it was delivered to a terminal: what it reads as, the image paths
// it carried left out, since the agent lifts them into attachments.
export function sentPrompt(input: string | string[]): SentPrompt {
  if (typeof input === "string") return { text: joined([input]) };
  const words = input.filter((part) => attachedImage(part) === null);
  return { text: joined(words), ...(words.length < input.length && { parts: input }) };
}

export const sentText = (input: string | string[]): string => sentPrompt(input).text;

export const picturesOf = (prompt: PendingPrompt): string[] =>
  (prompt.parts ?? []).map(attachedImage).filter((path) => path !== null);

// A sent prompt as the composer takes it, each picture a chip where it was.
export function promptToEdit({ text, parts }: SentPrompt): { text: string; images: Record<string, string> } {
  const images: Record<string, string> = {};
  if (!parts) return { text, images };
  const written = parts.map((part) => {
    const path = attachedImage(part);
    if (path === null) return part;
    const token = Object.keys(images).length + 1;
    images[token] = path;
    return ` [Image #${token}] `;
  });
  return { text: joined(written), images };
}

// Every route a prompt takes into a terminal calls this, for the conversation
// views showing that terminal.
export function notePromptSent(terminalId: string, input: string | string[]): void {
  const set = listeners.get(terminalId);
  if (!set?.size) return;
  const sent = sentPrompt(input);
  if (!sent.text && !sent.parts) return;
  for (const listener of set) listener(sending.due ? { ...sent, later: true } : sent, sending.staying);
}

export const onPromptSent = (terminalId: string, listener: Listener) => listen(listeners, terminalId, listener);

// A prompt noted as sent went back to its message box: the agent never got it.
export function notePromptReturned(terminalId: string, input: string | string[]): void {
  for (const listener of returnListeners.get(terminalId) ?? []) listener(sentPrompt(input));
}

export const onPromptReturned = (terminalId: string, listener: ReturnListener) =>
  listen(returnListeners, terminalId, listener);

// A "!" command is written down with a space after its mark, however it was typed.
const words = (text: string) => text.replace(/\s+/g, " ").trim().replace(/^! /, "!");

// Whether `item` is the prompt that said `sent`: the list has only the start of a
// long one, ending in "…".
function says(item: PromptItem, sent: string): boolean {
  const shown = words(item.text);
  return item.cut ? words(sent).startsWith(shown.slice(0, -1).trimEnd()) : words(sent) === shown;
}

// The newest entry that stays where it is: a compaction at the end of the list
// moves after the next prompt once that comes (agent_conversation_claude.rs).
export function newestSettled(items: ConversationItem[]): string | null {
  return items.findLast((item) => item.kind !== "notice" || item.notice !== "compacted")?.id ?? null;
}

// The prompts still on their way once the list holds `items`. `known` is the
// newest settled entry the last look saw: null when there was none, undefined
// when the list was never read. Each prompt after it takes the pending one with
// its words, else the oldest still on its way, as an agent takes them in order;
// with nothing to go from, only the words count. One that failed goes by its
// words alone, and only when none on its way has them: they're nowhere else. None
// is an entry from before it was sent.
export function settlePending(
  pending: PendingPrompt[],
  items: ConversationItem[],
  known: string | null | undefined,
): PendingPrompt[] {
  if (pending.length === 0) return pending;
  const placeOf = (id: string | null | undefined) => (id ? items.findIndex((item) => item.id === id) : -1);
  const left = pending.map((prompt) => ({ prompt, after: placeOf(prompt.after) }));
  const anchor = Math.max(placeOf(known), left[0].after);
  const inOrder = known === null || anchor !== -1;
  for (let at = anchor + 1; at < items.length && left.length > 0; at++) {
    const item = items[at];
    if (item.kind !== "prompt") continue;
    const take = (fits: (prompt: PendingPrompt) => boolean) => {
      const match = left.findIndex(({ prompt, after }) => after < at && fits(prompt));
      if (match !== -1) left.splice(match, 1);
      return match !== -1;
    };
    const same = (prompt: PendingPrompt) => says(item, prompt.text);
    if (take((prompt) => !prompt.failed && same(prompt)) || take(same)) continue;
    if (inOrder) take((prompt) => !prompt.failed);
  }
  return left.length === pending.length ? pending : left.map(({ prompt }) => prompt);
}

// How far behind this computer's clock the one running the chat may be.
const SKEW_MS = 60_000;

// Tells an entry from before `oldest`, the first of the prompts on their way, was
// sent, or that they were settled by already: a list with one holds all that came since.
export const predates =
  (oldest: PendingPrompt, known: string | null | undefined) =>
  (item: ConversationItem): boolean =>
    item.id === known || item.id === oldest.after || (item.at ?? Infinity) < oldest.at - SKEW_MS;
