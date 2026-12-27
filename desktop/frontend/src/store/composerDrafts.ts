// Per-terminal composer drafts. The composer is remounted per terminal (keyed
// by id), so its in-progress text, pasted images and history are snapshotted
// here on every change and restored when that terminal is shown again. This is
// deliberately a plain module Map (not a reactive store): drafts change on every
// keystroke and must not trigger React re-renders.

import {
  deletePersistedDraft,
  loadPersistedDraft,
  persistDraft,
  schedulePersistDraft,
} from "./composerDraftPersist";
import { forgetChips } from "./composerChipMemory";
import { setComposerWriting } from "./composerWriting";
import { showDraftOnPhone } from "./phoneDraft";
import type { EditedTiming } from "./sendLater";

// One recalled (already-sent) message: the tokenized text plus the token→path
// map, so Arrow-Up recall rebuilds image chips exactly like the history popover.
export interface ComposerHistoryEntry {
  text: string; // serialized with [Image #N] tokens
  images: Record<string, string>; // token index -> local file path
}

// One prepared prompt ("input tab"). A composer can hold several at once so a
// user drafts multiple prompts and sends them one at a time; each carries its
// own text, pasted images and recall cursor.
export interface ComposerInputTab extends PromptTies {
  id: string;
  text: string; // serialized with [Image #N] tokens
  imagePaths: Map<number, string>; // token index -> local file path
  imgCounter: number;
  histIdx: number; // -1 == live draft; 0..n-1 indexes the shared history ring
  // The unsent draft Arrow-Up recall stepped off, restored when the cursor comes
  // back down past the newest message (the field is its only other copy).
  stash: ComposerStash | null;
}

// What a prompt stands for beyond its words, let go once they are cleared.
export interface PromptTies {
  // The to-do this prompt was put here for: sending it runs that to-do.
  todoId?: string;
  // Taken off the schedule to edit: what it goes back on with.
  edited?: EditedTiming;
  // The prompt on the schedule whose words these are, being changed: they are
  // saved to it rather than sent.
  editing?: string;
  // The saved draft it was opened from: sending the prompt makes that draft the
  // sent message, and saving it again updates it.
  draftId?: string;
}

export interface ComposerStash extends ComposerHistoryEntry, PromptTies {}

export const tiesOf = ({ todoId, edited, editing, draftId }: PromptTies): PromptTies => ({ todoId, edited, editing, draftId });

export interface ComposerDraft {
  tabs: ComposerInputTab[];
  activeTabId: string;
  // Sent-message recall ring, shared by every input tab of this terminal.
  history: ComposerHistoryEntry[];
}

const drafts = new Map<string, ComposerDraft>();

function cloneTab(tab: ComposerInputTab): ComposerInputTab {
  return {
    id: tab.id,
    text: tab.text,
    imagePaths: new Map(tab.imagePaths),
    imgCounter: tab.imgCounter,
    histIdx: tab.histIdx,
    stash: tab.stash ? { ...tab.stash, images: { ...tab.stash.images } } : null,
    ...tiesOf(tab),
  };
}

function cloneDraft(draft: ComposerDraft): ComposerDraft {
  return {
    tabs: draft.tabs.map(cloneTab),
    activeTabId: draft.activeTabId,
    history: draft.history.map((h) => ({ text: h.text, images: { ...h.images } })),
  };
}

// Terminals with unsent text in a composer this window doesn't hold, by who
// holds it (useReportUnsentText.ts).
const unsentElsewhere = new Map<string, Set<string>>();

export function noteUnsentElsewhere(terminalId: string, from: string, unsent: boolean): void {
  const held = unsentElsewhere.get(terminalId) ?? new Set<string>();
  if (unsent) held.add(from);
  else held.delete(from);
  if (held.size > 0) unsentElsewhere.set(terminalId, held);
  else unsentElsewhere.delete(terminalId);
}

/** Whether something is written in a terminal's composer and not sent yet, here
 *  or in a window or on a computer that shows the same terminal. */
export const hasComposerText = (terminalId: string, historyKey?: string): boolean =>
  unsentElsewhere.has(terminalId) || hasDraftText(terminalId, historyKey);

/** The same, of this window's own composer. */
export function hasDraftText(terminalId: string, historyKey?: string): boolean {
  const draft = loadComposerDraft(terminalId, historyKey);
  return draft?.tabs.some((tab) => tab.text.trim() !== "" || tab.imagePaths.size > 0) ?? false;
}

export function createInputTab(): ComposerInputTab {
  return { id: crypto.randomUUID(), text: "", imagePaths: new Map(), imgCounter: 0, histIdx: -1, stash: null };
}

// A lone blank prompt is the empty state, not something the user prepared: a
// prompt that arrives takes its place rather than leaving an empty tab behind.
export function isLoneBlank(tabs: ComposerInputTab[]): boolean {
  return tabs.length === 1 && tabs[0].text.trim() === "";
}

function activeTabOf(draft: ComposerDraft): ComposerInputTab | undefined {
  return draft.tabs.find((t) => t.id === draft.activeTabId) ?? draft.tabs[0];
}

/** The prompt on screen in a terminal's composer. */
export function activePrompt(terminalId: string, historyKey?: string): ComposerInputTab | undefined {
  const draft = loadComposerDraft(terminalId, historyKey);
  return draft && activeTabOf(draft);
}

/** What the prompt on screen in a terminal's composer says. */
export const composerTextOf = (terminalId: string, historyKey?: string): string => activePrompt(terminalId, historyKey)?.text ?? "";

/** Whether a prompt in a terminal's composer is the to-do `todoId`. */
export function composerHoldsTodo(terminalId: string, historyKey: string, todoId: string): boolean {
  const draft = drafts.get(terminalId) ?? (historyKey === terminalId ? undefined : loadPersistedDraft(historyKey));
  return draft?.tabs.some((tab) => tab.todoId === todoId || tab.stash?.todoId === todoId) ?? false;
}

// loadComposerDraft hands back a deep clone so each composer owns an isolated
// working copy. saveComposerDraft parks that same copy by reference — the owning
// composer is its only writer and the next load clones again — so typing, which
// saves on every keystroke, never re-clones every tab's image map and the whole
// history ring.
//
// `historyKey` opts the draft into the on-disk layer, which is what carries it
// across an app restart (this Map only lives as long as the process). Callers
// that are disposing a session rather than closing a tab omit it, so the typed
// text is still there when the terminal comes back.
export function loadComposerDraft(terminalId: string, historyKey?: string): ComposerDraft | undefined {
  const draft = drafts.get(terminalId);
  if (draft) return cloneDraft(draft);
  return historyKey ? loadPersistedDraft(historyKey) : undefined;
}

export function saveComposerDraft(terminalId: string, draft: ComposerDraft, historyKey?: string): void {
  drafts.set(terminalId, draft);
  setComposerWriting(terminalId, draft.tabs.some((tab) => tab.text.trim() !== ""));
  if (historyKey) schedulePersistDraft(historyKey, draft);
}

export function forgetComposerDraft(terminalId: string, historyKey?: string): void {
  drafts.delete(terminalId);
  unsentElsewhere.delete(terminalId);
  setComposerWriting(terminalId, false);
  forgetChips(terminalId);
  if (historyKey) deletePersistedDraft(historyKey);
}

// A mounted composer registers here so an inbound remote draft (typed on the
// phone) reaches its live editor. At most one composer is mounted per terminal.
type RemoteDraftCallback = (text: string) => void;
const remoteDraftSubs = new Map<string, RemoteDraftCallback>();

export function subscribeRemoteDraft(terminalId: string, cb: RemoteDraftCallback): () => void {
  remoteDraftSubs.set(terminalId, cb);
  return () => {
    if (remoteDraftSubs.get(terminalId) === cb) remoteDraftSubs.delete(terminalId);
  };
}

// Apply a remote draft (phone-typed) to a terminal's active input. When its
// composer is mounted the callback owns the change (it writes the live editor and
// re-parks the draft, and may drop the apply if the user is actively typing);
// otherwise the parked draft, or the one kept on disk since before a relaunch, is
// updated in place so the text is there when the composer next mounts.
//
// Returns the to-do an input held and no longer does, the phone having emptied
// it where no composer was mounted to notice.
export function applyRemoteDraft(terminalId: string, text: string, historyKey?: string): string | undefined {
  const cb = remoteDraftSubs.get(terminalId);
  if (cb) {
    cb(text);
    return undefined;
  }
  const durable = historyKey === terminalId ? undefined : historyKey;
  const draft = loadComposerDraft(terminalId, durable);
  const active = draft && activeTabOf(draft);
  if (active) {
    const blank = text.trim() === "";
    const freed = active.stash?.todoId ?? (blank ? active.todoId : undefined);
    Object.assign(active, { text, histIdx: -1, stash: null }, blank ? tiesOf({}) : {});
    saveComposerDraft(terminalId, draft, durable);
    return freed;
  }
  const tab = createInputTab();
  tab.text = text;
  saveComposerDraft(terminalId, { tabs: [tab], activeTabId: tab.id, history: draft?.history ?? [] }, durable);
  return undefined;
}

// A prompt handed to this terminal from another composer ("move to another
// tab"). Unlike a remote draft it never overwrites what is already typed there:
// it arrives as its own prepared prompt, so the target keeps whatever it had.
type InboundPromptCallback = (text: string, images: Record<string, string>, ties?: PromptTies) => void;
const inboundPromptSubs = new Map<string, InboundPromptCallback>();

export function subscribeInboundPrompt(terminalId: string, cb: InboundPromptCallback): () => void {
  inboundPromptSubs.set(terminalId, cb);
  return () => {
    if (inboundPromptSubs.get(terminalId) === cb) inboundPromptSubs.delete(terminalId);
  };
}

export function tabFromPrompt(text: string, images: Record<string, string>, ties: PromptTies = {}): ComposerInputTab {
  const tab = { ...createInputTab(), ...tiesOf(ties) };
  tab.text = text;
  for (const [token, path] of Object.entries(images)) {
    const n = Number(token);
    if (!Number.isFinite(n) || !path) continue;
    tab.imagePaths.set(n, path);
    // A later paste in the target must not hand out a token this prompt already
    // brought with it, which would point two chips at one path.
    tab.imgCounter = Math.max(tab.imgCounter, n);
  }
  return tab;
}

// Park a prompt in another terminal's composer as a new prepared prompt. A
// mounted composer takes it live (and switches to it); an unmounted one gets it
// in its parked draft, persisted under `historyKey` so a move still arrives when
// the app is quit before that terminal is ever looked at.
//
// Parking is window-local: a detached window holds its own copy of these drafts,
// so a move aimed at a tab whose composer is live in the OTHER window lands in
// this one's parked copy and is overwritten when that window next saves. A tab
// mounted here — the ordinary case — goes through the callback instead and is
// never affected.
export function deliverPromptDraft(
  terminalId: string,
  historyKey: string,
  text: string,
  images: Record<string, string>,
  ties: PromptTies = {},
): void {
  const cb = inboundPromptSubs.get(terminalId);
  if (cb) {
    cb(text, images, ties);
    return;
  }
  showDraftOnPhone(terminalId, text, ties.todoId);
  const tab = tabFromPrompt(text, images, ties);
  // A tab old enough to predate history keys falls back to its pty id, which Rust
  // re-mints every launch — durable storage under that key would resurface this
  // prompt in whatever tab inherits the id next, so it stays in memory only.
  const durable = historyKey === terminalId ? undefined : historyKey;
  const draft = loadComposerDraft(terminalId, durable);
  const open = ties.editing && draft?.tabs.find((t) => t.editing === ties.editing);
  if (draft && open) {
    saveComposerDraft(terminalId, { ...draft, activeTabId: open.id }, durable);
    return;
  }
  if (draft && draft.tabs.length > 0) {
    const tabs = isLoneBlank(draft.tabs) ? [tab] : [...draft.tabs, tab];
    saveComposerDraft(terminalId, { ...draft, tabs, activeTabId: tab.id }, durable);
    return;
  }
  saveComposerDraft(terminalId, { tabs: [tab], activeTabId: tab.id, history: [] }, durable);
}

// What a tab about to open has waiting in its input. Only on disk, where the
// composer looks for it: the window that shows the tab may not be this one, and
// a copy held here would still count as unsent once it's sent from there.
export function startComposerDraft(historyKey: string, text: string): void {
  const tab = tabFromPrompt(text, {});
  persistDraft(historyKey, { tabs: [tab], activeTabId: tab.id, history: [] });
}

// Text such as an "@path" mention handed to a terminal's input from elsewhere in
// the window (the Files tab's "Mention in agent"). It joins what is typed there;
// a block (a quote from the terminal) goes on lines of its own. `images` maps the
// `[Image #N]` tokens in `text` to files, which arrive as chips.
type ComposerInsertCallback = (text: string, block: boolean, images: Record<string, string>) => void;
const insertSubs = new Map<string, ComposerInsertCallback>();

export function subscribeComposerInsert(terminalId: string, cb: ComposerInsertCallback): () => void {
  insertSubs.set(terminalId, cb);
  return () => {
    if (insertSubs.get(terminalId) === cb) insertSubs.delete(terminalId);
  };
}

// A terminal's input, focused from elsewhere in the window: told no from the
// conversation, the agent waits to hear what to do instead.
const focusSubs = new Map<string, () => void>();

export function subscribeComposerFocus(terminalId: string, cb: () => void): () => void {
  focusSubs.set(terminalId, cb);
  return () => {
    if (focusSubs.get(terminalId) === cb) focusSubs.delete(terminalId);
  };
}

/** False when no input is there to focus. */
export function focusComposer(terminalId: string): boolean {
  const focus = focusSubs.get(terminalId);
  focus?.();
  return !!focus;
}

// A tab being opened to type a reply in: its input keeps the focus a waiting
// agent's terminal would otherwise take.
const REPLY_WAIT_MS = 10_000;
let opening: { terminalId: string; until: number } | null = null;

export function openToReply(terminalId: string): void {
  opening = { terminalId, until: Date.now() + REPLY_WAIT_MS };
}

export const openedToReply = (terminalId: string): boolean =>
  opening?.terminalId === terminalId && Date.now() < opening.until;

// Each mapped token in `text` renumbered past the prompt's own images, so it
// can't take over a chip already there.
function adoptImages(tab: ComposerInputTab, text: string, images: Record<string, string>): string {
  return text.replace(/\[Image #(\d+)\]/g, (token, n: string) => {
    const path = images[n];
    if (!path) return token;
    tab.imgCounter += 1;
    tab.imagePaths.set(tab.imgCounter, path);
    return `[Image #${tab.imgCounter}]`;
  });
}

// A mounted composer takes `text` at its caret; otherwise it goes on the end of
// the parked prompt, there when that composer mounts. True when it went live.
export function insertComposerText(
  terminalId: string,
  historyKey: string,
  text: string,
  block = false,
  images: Record<string, string> = {},
): boolean {
  const cb = insertSubs.get(terminalId);
  if (cb) {
    cb(text, block, images);
    return true;
  }
  const durable = historyKey === terminalId ? undefined : historyKey;
  const draft = loadComposerDraft(terminalId, durable);
  const tab = draft && activeTabOf(draft);
  if (!draft || !tab) {
    const fresh = createInputTab();
    fresh.text = adoptImages(fresh, text, images);
    saveComposerDraft(terminalId, { tabs: [fresh], activeTabId: fresh.id, history: draft?.history ?? [] }, durable);
    return false;
  }
  text = adoptImages(tab, text, images);
  if (block) tab.text = tab.text.trim() === "" ? text : `${tab.text.replace(/\s+$/, "")}\n\n${text}`;
  else tab.text = tab.text === "" || /\s$/.test(tab.text) ? tab.text + text : `${tab.text} ${text}`;
  saveComposerDraft(terminalId, draft, durable);
  return false;
}
