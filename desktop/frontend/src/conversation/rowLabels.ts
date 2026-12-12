import { count } from "../count";
import { clockLabel, dayOffset, startOfDay } from "../sendLater/time";
import type { ToolItem } from "./types";

export const gapLabel = (hours: number) => (hours === 1 ? "An hour later" : `${hours} hours later`);

// "Read 3 files", "Searched twice", "Read 2 files, searched once", or what the
// last call is at while the agent is still going.
export function lookupsLabel(run: ToolItem[], live: boolean): string {
  const calls = run.filter((call) => call.what === "read" || call.what === "search");
  const last = calls[calls.length - 1];
  if (live && last?.state === "running") return last.what === "read" ? "Reading…" : "Searching…";
  const reads = calls.filter((call) => call.what === "read").length;
  const searches = calls.length - reads;
  const times = searches === 1 ? "once" : searches === 2 ? "twice" : `${searches} times`;
  if (reads === 0) return `Searched ${times}`;
  const read = `Read ${count(reads, "file", "files")}`;
  return searches === 0 ? read : `${read}, searched ${times}`;
}

// "Ran 6 commands".
export function commandsLabel(run: ToolItem[]): string {
  return `Ran ${count(run.filter((call) => call.what === "run").length, "command", "commands")}`;
}

const thisYearFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" });
const otherYearFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

// "Today", "Yesterday", or the date.
export function dayLabel(day: number, now = Date.now()): string {
  const offset = dayOffset(day, now);
  if (offset === 0) return "Today";
  if (offset === -1) return "Yesterday";
  const thisYear = new Date(day).getFullYear() === new Date(now).getFullYear();
  return (thisYear ? thisYearFormat : otherYearFormat).format(day);
}

// "9:20 AM" today, else "Yesterday 9:20 AM" or the date and time.
export function forkWhen(at: number, now = Date.now()): string {
  const day = dayOffset(startOfDay(at), now) === 0 ? "" : `${dayLabel(startOfDay(at), now)} `;
  return `${day}${clockLabel(at)}`;
}
