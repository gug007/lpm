import type { CommandMap } from "../backend";
import type { NewScheduledPrompt, ScheduledPrompt, ScheduledPromptKind } from "../../store/sendLater";
import { queuedIn, reordered } from "../../sendLater/queue";
import { emitEvent } from "../ipc";

// Send later in Demo Mode, kept in memory: a prompt queued while an agent
// works, or set for a time, goes out through the window's runner as on a Mac.
let items: ScheduledPrompt[] = [];
let rev = 0;
let next = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

const str = (value: unknown) => (typeof value === "string" ? value : "");
const num = (value: unknown) => (typeof value === "number" ? value : 0);
const snapshot = () => ({ rev, sender: true, items: structuredClone(items) });

function changed(): void {
  rev++;
  emitEvent("send-later-changed", snapshot());
}

// One set for a time falls due then.
function arm(item: ScheduledPrompt): void {
  clearTimeout(timers.get(item.id));
  timers.delete(item.id);
  if (item.state !== "scheduled") return;
  const timer = setTimeout(() => {
    timers.delete(item.id);
    if (item.state !== "scheduled") return;
    item.state = "due";
    changed();
  }, Math.max(0, item.dueAt - Date.now()));
  timers.set(item.id, timer);
}

function find(id: unknown): ScheduledPrompt {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error("That prompt is no longer scheduled.");
  return found;
}

function take(id: unknown): ScheduledPrompt | null {
  const found = items.find((item) => item.id === id);
  if (!found) return null;
  items = items.filter((item) => item !== found);
  clearTimeout(timers.get(found.id));
  timers.delete(found.id);
  changed();
  return structuredClone(found);
}

export const sendLaterCommands: CommandMap = {
  send_later_list: () => snapshot(),
  send_later_add: (args) => {
    const prompt = (args.prompt ?? {}) as Partial<NewScheduledPrompt>;
    if (!str(prompt.text).trim()) throw new Error("There's nothing to send.");
    const now = Date.now();
    const kind: ScheduledPromptKind = prompt.kind || "time";
    const dueAt = kind === "done" ? now : num(prompt.dueAt);
    const item: ScheduledPrompt = {
      id: `demo-later-${++next}`,
      projectName: str(prompt.projectName),
      historyKey: str(prompt.historyKey),
      terminalLabel: str(prompt.terminalLabel),
      agent: str(prompt.agent),
      text: str(prompt.text),
      images: prompt.images ?? {},
      dueAt,
      createdAt: Math.min(num(prompt.createdAt) || now, now),
      state: dueAt > now ? "scheduled" : "due",
      kind,
      force: false,
      paused: kind === "done" && !prompt.after && queuedIn(items, str(prompt.historyKey)).some((other) => other.paused),
      repeatMs: num(prompt.repeatMs),
      ...(kind === "done" && prompt.after ? { after: prompt.after } : {}),
      ...(prompt.todoId ? { todoId: prompt.todoId } : {}),
      ...(prompt.draftId ? { draftId: prompt.draftId } : {}),
    };
    items.push(item);
    arm(item);
    changed();
    return structuredClone(item);
  },
  send_later_reschedule: (args) => {
    const item = find(args.id);
    item.kind = (str(args.kind) || item.kind) as ScheduledPromptKind;
    item.dueAt = num(args.dueAt);
    item.repeatMs = typeof args.repeatMs === "number" ? args.repeatMs : item.repeatMs;
    item.state = item.dueAt > Date.now() ? "scheduled" : "due";
    item.force = false;
    arm(item);
    changed();
    return null;
  },
  send_later_send_now: (args) => {
    const item = find(args.id);
    item.state = "due";
    item.force = true;
    item.paused = false;
    item.editing = false;
    arm(item);
    changed();
    return null;
  },
  send_later_sent: (args) => {
    const item = items.find((found) => found.id === args.id);
    if (!item?.repeatMs) return take(args.id);
    while (item.dueAt <= Date.now()) item.dueAt += item.repeatMs;
    item.state = "scheduled";
    item.force = false;
    arm(item);
    changed();
    return null;
  },
  send_later_remove: (args) => take(args.id),
  send_later_edit: (args) => {
    if (args.editing) find(args.id);
    const item = items.find((found) => found.id === args.id);
    if (item) item.editing = args.editing === true;
    changed();
    return null;
  },
  send_later_save: (args) => {
    if (!str(args.text).trim()) throw new Error("There's nothing to send.");
    const item = find(args.id);
    item.text = str(args.text);
    item.images = (args.images ?? {}) as Record<string, string>;
    item.editing = false;
    changed();
    return structuredClone(item);
  },
  send_later_pause_queue: (args) => {
    for (const item of queuedIn(items, str(args.historyKey))) item.paused = !item.force;
    changed();
    return null;
  },
  send_later_resume_queue: (args) => {
    for (const item of queuedIn(items, str(args.historyKey))) item.paused = false;
    changed();
    return null;
  },
  send_later_reorder_queue: (args) => {
    const ids = Array.isArray(args.ids) ? (args.ids as string[]) : [];
    const places = reordered(queuedIn(items, str(args.historyKey)), ids);
    for (const item of items) item.createdAt = places.get(item.id) ?? item.createdAt;
    changed();
    return null;
  },
};
