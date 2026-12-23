import { count } from "./count";
import { span } from "./keepAwake";
import { computerName, type SharingComputer } from "./workSharing";

export type Period = "today" | "week" | "month";

export const PERIODS: { value: Period; label: string; said: string }[] = [
  { value: "today", label: "Today", said: "today" },
  { value: "week", label: "Week", said: "this week" },
  { value: "month", label: "Month", said: "this month" },
];

export function saidOf(period: Period): string {
  return PERIODS.find((p) => p.value === period)!.said;
}

// A command that finished, on the computer with the id `on`.
export interface DoneCommand {
  id: number;
  command: string;
  on: string;
  ranMs: number;
  code: number;
  // What it printed can still be read.
  output: boolean;
}

// What a project's computers did in a period, as worksaved.rs tells it.
export interface WorkHistory {
  // How many commands finished.
  commands: number;
  // How long each of them worked, and how long at least one of them did.
  computers: { id: string; workMs: number }[];
  tookMs: number;
  // The last one to finish first, and no more than the last hundred.
  done: DoneCommand[];
}

export const NO_HISTORY: WorkHistory = { commands: 0, computers: [], tookMs: 0, done: [] };

const SHARE_COLORS = ["green", "violet", "blue", "amber", "pink", "teal"].map((c) => `var(--accent-${c}-text)`);
const OTHER_COLOR = "var(--accent-gray-text)";

const worked = (minutes: number) => (minutes > 0 ? span(minutes) : "under 1 min");

export interface SavedTime {
  label: string;
  detail: string;
  // Any at all: a minute of it.
  some: boolean;
  shares: { id: string; name: string; workMs: number; time: string; color: string }[];
}

// The time saved by working at the same time, and how long each computer worked.
// It all adds up in whole minutes, as shown.
export function savedTime(history: WorkHistory, period: Period, computers: SharingComputer[]): SavedTime {
  const none = { label: `No time saved yet ${saidOf(period)}`, some: false };
  if (history.commands === 0) return { ...none, detail: `No command finished ${saidOf(period)}`, shares: [] };
  const minutes = (ms: number) => Math.round(ms / 60_000);
  // Its place in the list, so that a computer keeps its color; past the end when it isn't there.
  const place = (id: string) => [...computers.map((c) => c.id), id].indexOf(id);
  const shares = history.computers.map(({ id, workMs }) => ({
    id,
    name: computerName(id, computers),
    workMs,
    time: worked(minutes(workMs)),
    color: place(id) < computers.length ? SHARE_COLORS[place(id) % SHARE_COLORS.length] : OTHER_COLOR,
  }));
  shares.sort((a, b) => place(a.id) - place(b.id));
  const work = history.computers.reduce((sum, c) => sum + minutes(c.workMs), 0);
  const took = minutes(history.tookMs);
  const detail = `${count(history.commands, "command", "commands")}, ${worked(work)} of work`;
  if (work <= took) return { ...none, detail, shares };
  const label = `${span(work - took)} saved ${saidOf(period)}`;
  return { label, detail: `${detail} in ${worked(took)}`, some: true, shares };
}
