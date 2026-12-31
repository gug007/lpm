import { create } from "zustand";
import {
  SendLaterAdd,
  SendLaterEdit,
  SendLaterList,
  SendLaterPauseQueue,
  SendLaterRemove,
  SendLaterReorderQueue,
  SendLaterReschedule,
  SendLaterResumeQueue,
  SendLaterSave,
  SendLaterSendNow,
  SendLaterSent,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { queuedIn, reordered } from "../sendLater/queue";

// Prompts waiting to be sent later. The backend owns the list and its clock (it
// marks each one due or missed); every window mirrors it here for display, and
// the main window's runner does the sending.

export type ScheduledPromptState = "scheduled" | "due" | "missed";
// "done": queued to go out once the agent finishes the turn it's on.
export type ScheduledPromptKind = "time" | "limit" | "done";

export interface ScheduledPrompt {
  id: string;
  projectName: string;
  // The terminal tab's persisted key; its live id changes on every launch.
  historyKey: string;
  terminalLabel: string;
  // The agent it was written for ("claude", "codex"…); empty for a plain shell.
  agent: string;
  // Serialized like the composer, with "[Image #N]" tokens.
  text: string;
  images: Record<string, string>;
  dueAt: number;
  createdAt: number;
  state: ScheduledPromptState;
  kind: ScheduledPromptKind;
  // Send now: it goes out without waiting for the agent to finish.
  force: boolean;
  // The agent was stopped with this prompt queued: held until the queue resumes.
  paused?: boolean;
  // Someone is changing what it says: held until they save or cancel.
  editing?: boolean;
  // Sent again this long after each time it goes out; 0 (or absent, from an
  // older backend) sends it once.
  repeatMs?: number;
  // A "done" prompt `lpm when-done` queued: the other tabs whose agents must
  // finish their turns first, besides this tab's own.
  after?: AfterTabs;
  // The to-do the prompt is: it shows Running once it goes out.
  todoId?: string;
  // The saved draft it was opened from: it stays a draft until the prompt goes
  // out, and is the sent message from then on.
  draftId?: string;
}

export interface AfterTab {
  projectName: string;
  historyKey: string;
  label: string;
}

// The first tab a prompt waits on, with the rest when it waits on several.
export interface AfterTabs extends AfterTab {
  also?: AfterTab[];
}

export function waitsOn(item: Pick<ScheduledPrompt, "after">): AfterTab[] {
  return item.after ? [item.after, ...(item.after.also ?? [])] : [];
}

export function isWhenDone(item: Pick<ScheduledPrompt, "kind">): boolean {
  return item.kind === "done";
}

export type NewScheduledPrompt = Pick<
  ScheduledPrompt,
  "projectName" | "historyKey" | "terminalLabel" | "agent" | "text" | "images" | "dueAt" | "kind" | "repeatMs" | "after" | "todoId" | "draftId"
> & {
  // Since when a prompt put back on the schedule has waited, which is its place
  // in the queue; one that is new joins the end.
  createdAt?: number;
};

interface Snapshot {
  rev: number;
  sender: boolean;
  items: ScheduledPrompt[];
}

// Why a due prompt hasn't gone out yet. Known only to the window that sends.
// "starting": no agent runs in the tab, only its shell; "settling": one does and
// is still drawing its screen. "after" waits on the other tab's agent, "gone" on
// one whose tab was closed. "stopped": you stopped the agent. "upload": an image didn't reach the tab's server.
export type SendLaterHold =
  | "busy"
  | "asking"
  | "panel"
  | "starting"
  | "settling"
  | "away"
  | "problem"
  | "stopped"
  | "after"
  | "gone"
  | "upload";

interface SendLaterStoreState {
  items: ScheduledPrompt[];
  // False until the first list arrives, so an empty list isn't mistaken for one.
  loaded: boolean;
  // Whether this copy of lpm sends; another copy on the same data may.
  sender: boolean;
  rev: number;
  holds: Record<string, SendLaterHold>;
  // Of the tabs a prompt waits on, the ones it still does, the one its hold is
  // about first.
  left: Record<string, AfterTab[]>;
}

export const useSendLater = create<SendLaterStoreState>(() => ({
  items: [],
  loaded: false,
  sender: false,
  rev: -1,
  holds: {},
  left: {},
}));

const byDue = (a: ScheduledPrompt, b: ScheduledPrompt) => a.dueAt - b.dueAt;

// Snapshots can arrive out of order (the first fetch racing a change event);
// one older than the list already held is dropped.
function applySnapshot(snap: Snapshot | null | undefined) {
  if (!snap || !Array.isArray(snap.items)) return;
  useSendLater.setState((s) => {
    if (snap.rev <= s.rev) return s;
    const items = [...snap.items].sort(byDue);
    const live = new Set(items.map((i) => i.id));
    const kept = <T,>(byId: Record<string, T>) => Object.fromEntries(Object.entries(byId).filter(([id]) => live.has(id)));
    return { items, holds: kept(s.holds), left: kept(s.left), rev: snap.rev, sender: snap.sender, loaded: true };
  });
}

let started = false;

export async function initSendLater(): Promise<void> {
  if (started) return;
  started = true;
  EventsOn("send-later-changed", (snap: Snapshot) => applySnapshot(snap));
  try {
    applySnapshot((await SendLaterList()) as Snapshot);
  } catch {
    /* an older backend without the list keeps it empty */
  }
}

export async function schedulePrompt(prompt: NewScheduledPrompt): Promise<ScheduledPrompt> {
  return (await SendLaterAdd(prompt)) as ScheduledPrompt;
}

export function reschedulePrompt(
  id: string,
  dueAt: number,
  kind?: ScheduledPromptKind,
  repeatMs?: number,
): Promise<void> {
  return SendLaterReschedule(id, dueAt, kind ?? null, repeatMs ?? null);
}

// Holds a prompt while it is edited, or lets it go as it was.
export function holdForEdit(id: string, editing: boolean): Promise<void> {
  return SendLaterEdit(id, editing);
}

// New words for a prompt that keeps its time and its repeat.
export async function savePrompt(id: string, text: string, images: Record<string, string>): Promise<ScheduledPrompt> {
  return (await SendLaterSave(id, text, images)) as ScheduledPrompt;
}

export function sendPromptNow(id: string): Promise<void> {
  return SendLaterSendNow(id);
}

export async function removePrompt(id: string): Promise<ScheduledPrompt | null> {
  return ((await SendLaterRemove(id)) as ScheduledPrompt | null) ?? null;
}

// It went out: off the list, or on to its next time when it repeats.
export function markPromptSent(id: string): Promise<unknown> {
  return SendLaterSent(id);
}

export function pauseQueue(historyKey: string): Promise<void> {
  return SendLaterPauseQueue(historyKey);
}

export function resumeQueue(historyKey: string): Promise<void> {
  return SendLaterResumeQueue(historyKey);
}

// The new order shows at once; the snapshot that follows confirms it, or puts
// the old one back when the backend refused.
export async function reorderQueue(historyKey: string, ids: string[]): Promise<void> {
  const before = useSendLater.getState().items;
  const places = reordered(queuedIn(before, historyKey), ids);
  const items = before.map((item) => {
    const createdAt = places.get(item.id);
    return createdAt === undefined || createdAt === item.createdAt ? item : { ...item, createdAt };
  });
  useSendLater.setState({ items });
  try {
    await SendLaterReorderQueue(historyKey, ids);
  } catch (err) {
    useSendLater.setState((s) => (s.items === items ? { items: before } : s));
    throw err;
  }
}

export function setHold(id: string, hold: SendLaterHold | null): void {
  useSendLater.setState((s) => {
    if ((s.holds[id] ?? null) === hold) return s;
    const holds = { ...s.holds };
    if (hold) holds[id] = hold;
    else delete holds[id];
    return { holds };
  });
}

export function setWaitsLeft(id: string, left: AfterTab[]): void {
  useSendLater.setState((s) => {
    const before = s.left[id];
    if (before?.length === left.length && before.every((t, i) => t.historyKey === left[i].historyKey)) return s;
    return { left: { ...s.left, [id]: left } };
  });
}

// How a prompt put back in the input to edit was to go out: Send later opens on
// its time and repeat, and Send when done gives it back its place in the queue
// and the other tabs it waited on.
export type EditedTiming = Pick<ScheduledPrompt, "dueAt" | "repeatMs" | "createdAt" | "kind" | "after">;

export function timingOf({ dueAt, repeatMs, createdAt, kind, after }: ScheduledPrompt): EditedTiming {
  return { dueAt, repeatMs, createdAt, kind, after };
}

export function requeueOf(edited: EditedTiming | undefined): Pick<NewScheduledPrompt, "createdAt" | "after"> {
  return edited && isWhenDone(edited) ? { createdAt: edited.createdAt, after: edited.after } : {};
}
