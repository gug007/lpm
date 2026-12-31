import { minutesUntil, span, type KeepAwakeMode, type KeepAwakeNow } from "../../keepAwake";
import { parseWhen, shortWhenLabel } from "../../sendLater/time";
import type { PaletteItem } from "../types";

export interface AwakeActs {
  set: (mode: KeepAwakeMode, minutes?: number) => void;
}

const LEADS = "awake sleep caffeinate";
const ON_NOW = "On now";
const HOUR_MINUTES = 60;

const row = (id: string, title: string, run: () => void, more: Partial<PaletteItem> = {}): PaletteItem => ({
  id: `awake:${id}`,
  kind: "awake",
  title,
  keywords: "awake sleep caffeinate coffee mac computer",
  leads: LEADS,
  open: { label: "Turn on", run },
  ...more,
});

// Keep awake's own choices, as its menu has them. The boosts keep them in the
// menu's order. Off is there only while there is something to turn off.
export function awakeItems(now: KeepAwakeNow | null, acts: AwakeActs, at: number): PaletteItem[] {
  if (!now?.state.supported) return [];
  const { state, endsAt } = now;
  const onNow = (mode: KeepAwakeMode) => (state.mode === mode ? ON_NOW : undefined);
  const items = [
    row("60", "Keep awake for 1 hour", () => acts.set("timed", HOUR_MINUTES), { boost: 4 }),
    row("agents", "Keep awake while agents work", () => acts.set("agents"), { boost: 3, detail: onNow("agents") }),
    row("always", "Keep awake until I turn it off", () => acts.set("always"), { boost: 2, detail: onNow("always") }),
  ];
  if (state.mode === "off") return items;
  const until = state.mode === "timed" && endsAt !== null ? `On until ${shortWhenLabel(endsAt, at)}` : undefined;
  return [
    ...items,
    row("off", "Turn Keep awake off", () => acts.set("off"), {
      boost: 1,
      detail: until,
      open: { label: "Turn off", run: () => acts.set("off") },
    }),
  ];
}

const ASKED = /^(?:keep |stay )?(?:awake|sleep|caffeinate)\s+(?:for |until |till )?(.+)$/;

/** "awake 45m" and "awake 18:00": the time that was typed, as a choice. */
export function awakeTimeItem(query: string, acts: AwakeActs, at: number): PaletteItem | null {
  const typed = ASKED.exec(query.trim().toLowerCase().replace(/\s+/g, " "))?.[1];
  // A number alone could be minutes, hours or a time of day.
  if (!typed || /^\d+$/.test(typed)) return null;
  const end = parseWhen(typed, at);
  if (end === null) return null;
  const minutes = minutesUntil(end, new Date(at));
  const clock = /:|[ap]m?$|noon|midnight/.test(typed);
  return row(
    String(minutes),
    clock ? `Keep awake until ${shortWhenLabel(end, at)}` : `Keep awake for ${span(minutes)}`,
    () => acts.set("timed", minutes),
    { boost: 10, keywords: query, detail: clock ? undefined : `Until ${shortWhenLabel(end, at)}` },
  );
}
