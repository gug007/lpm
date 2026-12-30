import { isoDate, parseIsoDate } from "./jobsScheduleRules";
import { addDays, startOfDay, startOfWeek } from "./scheduleBoard";
import type { Todo } from "./todos";

// The day a to-do waits for, as "YYYY-MM-DD" (todos_day.rs); "" is any day.

export interface QuickDay {
  label: string;
  day: string;
}

// The same day of the next month, or its last when that one is shorter.
function nextMonth(now: Date): Date {
  const last = new Date(now.getFullYear(), now.getMonth() + 2, 0).getDate();
  return new Date(now.getFullYear(), now.getMonth() + 1, Math.min(now.getDate(), last));
}

export function quickDays(now = new Date()): QuickDay[] {
  return [
    { label: "Tomorrow", day: isoDate(addDays(now, 1)) },
    { label: "Monday", day: isoDate(addDays(startOfWeek(now), 7)) },
    { label: "In 2 weeks", day: isoDate(addDays(now, 14)) },
    { label: "In a month", day: isoDate(nextMonth(now)) },
  ];
}

// "Dec 29", or "Tue, Dec 29" with its weekday, and its year once it's a year or
// more away.
export function dayLabel(day: string, now = new Date(), weekday?: "short"): string {
  const date = parseIsoDate(day);
  if (!date) return day;
  const far = date >= new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
  return date.toLocaleDateString(undefined, { weekday, month: "short", day: "numeric", year: far ? "numeric" : undefined });
}

export function longDayLabel(day: string): string {
  const date = parseIsoDate(day);
  return date ? date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : day;
}

// The six weeks from Monday a month's calendar shows, always six so it keeps its
// height from month to month; the days around the month fill the rest.
export function calendarDays(month: Date): Date[] {
  const start = startOfWeek(new Date(month.getFullYear(), month.getMonth(), 1));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

// The day a key moves a calendar's cursor to, never before today; null for a
// key that moves nothing.
export function moveCursor(cursor: Date, key: string, now = new Date()): Date | null {
  const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const today = startOfDay(now);
  let next: Date;
  if (key in step) next = addDays(cursor, step[key]);
  else if (key === "PageDown") next = nextMonth(cursor);
  else if (key === "PageUp") next = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
  else return null;
  return next < today ? today : next;
}

// Whether it waits for a day that hasn't come. The backend empties `nextOn`
// when it does.
export function heldTodo(todo: Todo): boolean {
  return todo.status === "todo" && !!todo.nextOn;
}

// Whether its day came today.
export function cameToday(todo: Todo, now: Date): boolean {
  return todo.status === "todo" && todo.cameUp === isoDate(now);
}

// The day to show as picked: today for one that came up today.
export function pickedDay(todo: Todo, now = new Date()): string {
  return cameToday(todo, now) ? todo.cameUp : todo.nextOn;
}

// What a waiting to-do says in place of its age: the day it waits for, or that
// today was it.
export function todoDay(todo: Todo, now = new Date()): { label: string; title: string } | null {
  if (heldTodo(todo)) return { label: dayLabel(todo.nextOn, now), title: `Next on ${longDayLabel(todo.nextOn)}` };
  if (cameToday(todo, now)) return { label: "Today", title: "It waited for today" };
  return null;
}
