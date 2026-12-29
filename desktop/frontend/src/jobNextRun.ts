const pad2 = (n: number) => String(n).padStart(2, "0");

export const clockTime = (at: Date) => `${pad2(at.getHours())}:${pad2(at.getMinutes())}`;

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// "today", "tomorrow", "yesterday", or for another day "Friday", "Oct 30".
export function dayOf(at: Date, now: Date): string {
  const daysAway = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  if (sameDay(at, now)) return "today";
  if (sameDay(at, daysAway(1))) return "tomorrow";
  if (sameDay(at, daysAway(-1))) return "yesterday";
  const days = Math.round(Math.abs(at.getTime() - now.getTime()) / 86400000);
  return at.toLocaleDateString(undefined, days < 7 ? { weekday: "long" } : { month: "short", day: "numeric" });
}

// The next run as the automations list shows it, beside the on/off switch:
// "Tomorrow 09:00", "Friday 17:00", "Oct 30 09:00".
export function nextRunLabel(nextFireAt: number | null | undefined, now: Date = new Date()): string {
  if (!nextFireAt) return "";
  const at = new Date(nextFireAt * 1000);
  if (at.getTime() <= now.getTime()) return "In a moment";
  return `${dayOf(at, now).replace(/^to/, "To")} ${clockTime(at)}`;
}

// A run gone by, inside a sentence: "yesterday 02:00", "Sunday 02:00", "Oct 3 02:00".
export function pastRunLabel(unix: number, now: Date = new Date()): string {
  const at = new Date(unix * 1000);
  return `${dayOf(at, now)} ${clockTime(at)}`;
}
