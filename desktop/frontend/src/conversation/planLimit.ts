import { resetDurationShort } from "../components/stats/limitsFormat";
import { whenWords } from "../sendLater/limitContinue";

// "resets 4am (Europe/Paris)", "resets Oct 9 at 5:30pm", and Codex's "try again
// at Dec 9th, 2026 6:52 PM".
const RESET =
  /\b(?:resets|try again at) (?:([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,?(?: (\d{4}))?,? (?:at )?)?(\d{1,2})(?::(\d{2}))? ?([ap])m\b(?: \(([\w/+-]+)\))?/i;
const EPOCH = /limit reached\|(\d{10})\b/;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MODEL = /\b(opus|sonnet|haiku|fable)\b/i;

const capital = (word: string) => word[0].toUpperCase() + word.slice(1).toLowerCase();

/** Which of a plan's limits its line names. */
export function limitTitle(text: string): string {
  const model = MODEL.exec(text)?.[1];
  if (model) return `${capital(model)} limit reached`;
  if (/\bweekly\b/i.test(text)) return "Weekly limit reached";
  return /\b(?:session|5-hour)\b/i.test(text) ? "Session limit reached" : "Usage limit reached";
}

function clockIn(zone: string | undefined, at: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month") - 1, day: part("day"), hour: part("hour"), minute: part("minute") };
}

// When a clock in `zone` reads that: a guess corrected by what it reads then,
// twice for one near a change of the clocks.
function atIn(zone: string | undefined, year: number, month: number, day: number, hour: number, minute: number): number {
  const wanted = Date.UTC(year, month, day, hour, minute);
  let at = wanted;
  for (let i = 0; i < 2; i++) {
    const read = clockIn(zone, at);
    at += wanted - Date.UTC(read.year, read.month, read.day, read.hour, read.minute);
  }
  return at;
}

/** When the limit a line said at `saidAt` names resets, null when it doesn't say. */
export function limitResetIn(text: string, saidAt: number): number | null {
  const epoch = EPOCH.exec(text);
  if (epoch) return Number(epoch[1]) * 1000;
  const m = RESET.exec(text);
  if (!m) return null;
  const [, monthName, day, year, hour, minute, half, named] = m;
  const hours = (Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  const minutes = Number(minute ?? 0);
  const resets = (zone: string | undefined) => {
    const said = clockIn(zone, saidAt);
    if (monthName === undefined) {
      const at = atIn(zone, said.year, said.month, said.day, hours, minutes);
      return at > saidAt ? at : atIn(zone, said.year, said.month, said.day + 1, hours, minutes);
    }
    const month = MONTHS.indexOf(monthName.toLowerCase());
    if (month === -1) return null;
    const at = atIn(zone, Number(year ?? said.year), month, Number(day), hours, minutes);
    return year === undefined && at <= saidAt ? atIn(zone, said.year + 1, month, Number(day), hours, minutes) : at;
  };
  try {
    return resets(named);
  } catch {
    return resets(undefined);
  }
}

/** "Resets at 3:00 PM, in 1h 42m.", or once it has: "The limit reset at 3:00 PM." */
export function limitResetWords(at: number, now: number): string {
  return at > now
    ? `Resets ${whenWords(at, now)}, in ${resetDurationShort(at / 1000, now)}.`
    : `The limit reset ${whenWords(at, now).replace("Yesterday", "yesterday")}.`;
}
