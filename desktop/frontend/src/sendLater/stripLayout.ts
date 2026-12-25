import type { ScheduledPrompt } from "../store/sendLater";
import { clockLabel, countdownLabel, shortWhenLabel } from "./time";
import { toX, type TimelineScale } from "./timeline";

export interface StripGroup {
  // Where the dot sits, 0 to 1. Waiting and missed prompts sit at now; one
  // later than the line reaches is pinned to its right end.
  x: number;
  pinned: boolean;
  items: ScheduledPrompt[];
  // Room in pixels for the dot and its label, which reads toward the next
  // group's dot (or the line's end), or back from its own dot when `flipped`.
  room: number;
  flipped: boolean;
}

// Dots closer than this fold into one, whose card lists them all.
const MIN_DOT_GAP = 14;
// Room the pinned group's label needs to the left of the line's end.
const PIN_LABEL_ROOM = 150;
// Room a dot and its whole time need, as in "Tomorrow 9:00 · in 13h 58m".
const LABEL_ROOM = 180;
// Room a dot and its clock time alone need.
const CLOCK_ROOM = 84;

export function layoutStrip(items: ScheduledPrompt[], scale: TimelineScale, widthPx: number): StripGroup[] {
  const placed = items
    .map((item) => {
      const atNow = item.state !== "scheduled";
      const pinned = !atNow && item.dueAt > scale.end;
      return { item, x: atNow ? 0 : pinned ? 1 : toX(scale, item.dueAt), pinned };
    })
    .sort((a, b) => a.x - b.x || a.item.dueAt - b.item.dueAt);
  const groups: StripGroup[] = [];
  for (const p of placed) {
    const last = groups[groups.length - 1];
    if (last && (p.x - last.x) * widthPx < MIN_DOT_GAP) {
      last.items.push(p.item);
      // A dot this close to the line's end joins the pin there rather than
      // sitting on top of it.
      if (p.pinned) {
        last.pinned = true;
        last.x = 1;
      }
      continue;
    }
    groups.push({ x: p.x, pinned: p.pinned, items: [p.item], room: 0, flipped: false });
  }
  // The pin's label reads leftward from the line's end; a dot inside that
  // stretch would sit under it, so it joins the pin instead.
  const pin = groups[groups.length - 1];
  while (pin?.pinned && groups.length > 1 && (1 - groups[groups.length - 2].x) * widthPx < PIN_LABEL_ROOM) {
    const [before] = groups.splice(groups.length - 2, 1);
    pin.items.unshift(...before.items);
  }
  groups.forEach((g, i) => {
    const next = groups[i + 1];
    // A pin's label reads leftward from the end, so the room before it stops
    // where that label starts.
    if (g.pinned) g.room = i === 0 ? widthPx : PIN_LABEL_ROOM;
    else if (next?.pinned) g.room = Math.max(0, (1 - g.x) * widthPx - PIN_LABEL_ROOM);
    else g.room = ((next ? next.x : 1) - g.x) * widthPx;
  });
  // With too little room ahead and more behind, a label reads leftward, leaving
  // the one before it room for its clock time.
  groups.forEach((g, i) => {
    const before = groups[i - 1];
    const behind = (g.x - (before?.x ?? 0)) * widthPx;
    const free = before && !before.flipped ? behind - CLOCK_ROOM : behind;
    const room = Math.min(free, LABEL_ROOM);
    if (g.pinned || g.room >= room || room < CLOCK_ROOM) return;
    g.flipped = true;
    g.room = before ? room : behind;
    if (before && !before.flipped) before.room = behind - room;
  });
  return groups;
}

// What the dot, the arrow and the gaps around a label take of a group's room.
const LABEL_EXTRAS = 36;
const WORDS_GAP = 6;
// The prompt's words are worth showing from this width up.
const MIN_WORDS = 36;
// So is a title with no time in it, cut short.
const MIN_TITLE = 48;

export interface StripLabel {
  when: string;
  words: string;
  // `when` holds no time, so it may be cut short.
  cuts: boolean;
}

// How a group's time can read, from everything there is to say down to the
// clock time alone: the countdown goes first, then the day, then how many more
// the dot holds. A pinned one keeps its day, since the line it ends doesn't
// reach that far. Empty for a prompt with no time to say.
export function timeForms(group: Pick<StripGroup, "items" | "pinned">, first: boolean, now: number): string[] {
  const [lead] = group.items;
  if (lead.state === "due" || (lead.state === "missed" && lead.kind === "done")) return [];
  const more = group.items.length > 1 ? ` +${group.items.length - 1}` : "";
  const clock = clockLabel(lead.dueAt);
  const when = shortWhenLabel(lead.dueAt, now);
  if (lead.state === "missed") {
    return [`Missed · was due ${when}${more}`, `Missed · was due ${clock}${more}`, `Missed · ${clock}${more}`, `Missed · ${clock}`, clock];
  }
  if (group.pinned) return [`${when}${more}`, when];
  const full = first ? [`${when} · ${countdownLabel(lead.dueAt, now)}${more}`] : [];
  return [...full, `${when}${more}`, `${clock}${more}`, clock];
}

// The label that fits a group's room: the prompt's words give way first, then
// the time takes a shorter form. A time is never cut, so with no room for the
// clock there is none; `title`, for a prompt with no time, may be.
export function fitLabel(
  forms: string[],
  words: string,
  title: string,
  room: number,
  widthOf: (text: string) => number,
): StripLabel | null {
  const space = room - LABEL_EXTRAS;
  if (forms.length === 0) return space >= Math.min(MIN_TITLE, widthOf(title)) ? { when: title, words: "", cuts: true } : null;
  const when = forms.find((form) => widthOf(form) <= space);
  if (!when) return null;
  const left = space - widthOf(when) - WORDS_GAP;
  const fits = when === forms[0] && words !== "" && left >= Math.min(MIN_WORDS, widthOf(words));
  return { when, words: fits ? words : "", cuts: false };
}
