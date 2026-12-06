import { basename, isRootedPath } from "./path";
import { HOUR, addDays, atClock, clockLabel, dayOffset, nextMorning, startOfDay, shortWhenLabel } from "./sendLater/time";

// How much each project says on this computer: everything Settings allows, only
// what needs you, or nothing; a mute that lifts by itself; and a sound of its
// own. Kept per computer under `projectNotify`, keyed by the project's name
// as the sidebar names it (a paired computer's project is `peer-{slug}-{name}`).
// A project with no entry of its own follows the one it was duplicated from.
// The sidebar still shows every state. Keep in step with projectnotify.rs.

export type ProjectNotifyLevel = "all" | "waiting" | "off";
export const PROJECT_SOUND_SETS = ["bell", "marimba", "soft"] as const;
export type ProjectSoundSet = (typeof PROJECT_SOUND_SETS)[number];

export interface ProjectNotify {
  level?: ProjectNotifyLevel;
  // Named as Settings' sounds are, plus lpm's sets (`lpm:bell`, a chime for
  // each event): a system sound's name or an audio file's full path, which
  // then plays for every event.
  sound?: string;
  // When the mute lifts, in ms.
  mutedUntil?: number;
}

export type ProjectNotifyMap = Record<string, ProjectNotify>;

export const LEVELS: { id: ProjectNotifyLevel; label: string; hint: string }[] = [
  { id: "all", label: "All", hint: "Everything Settings › Notifications allows" },
  { id: "waiting", label: "Only when it needs me", hint: "An agent waiting on you; finished agents stay quiet" },
  { id: "off", label: "Off", hint: "No sounds, banners or toasts" },
];

export const LEVEL_LABEL: Record<ProjectNotifyLevel, string> = Object.fromEntries(
  LEVELS.map((l) => [l.id, l.label]),
) as Record<ProjectNotifyLevel, string>;

export const SOUND_SET_LABEL: Record<ProjectSoundSet, string> = { bell: "Bell", marimba: "Marimba", soft: "Soft" };

const SET_PREFIX = "lpm:";

// How sound.rs names a set.
export const soundSetSpec = (set: ProjectSoundSet) => `${SET_PREFIX}${set}`;

export function soundSetOf(sound: string | undefined): ProjectSoundSet | null {
  const set = sound?.startsWith(SET_PREFIX) ? sound.slice(SET_PREFIX.length) : null;
  return PROJECT_SOUND_SETS.includes(set as ProjectSoundSet) ? (set as ProjectSoundSet) : null;
}

/** A system sound or an audio file, rather than one of lpm's sets. */
export const isCustomSound = (sound: string | undefined): sound is string => !!sound && !soundSetOf(sound);

// sound.rs plays a system sound only by a plain name, so nothing reaches
// outside the sounds folder.
const SYSTEM_SOUND_NAME = /^[A-Za-z0-9 _-]+$/;

function isProjectSound(v: unknown): v is string {
  if (typeof v !== "string" || !v) return false;
  if (v.startsWith(SET_PREFIX)) return soundSetOf(v) !== null;
  return isRootedPath(v) || SYSTEM_SOUND_NAME.test(v);
}

export function projectSoundLabel(sound: string): string {
  const set = soundSetOf(sound);
  if (set) return SOUND_SET_LABEL[set];
  return isRootedPath(sound) ? basename(sound) || sound : sound;
}

const isLevel = (v: unknown): v is ProjectNotifyLevel => v === "all" || v === "waiting" || v === "off";

export function normalizeProjectNotify(raw: unknown): ProjectNotifyMap | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: ProjectNotifyMap = {};
  for (const [name, value] of Object.entries(raw)) {
    if (!name || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const v = value as Record<string, unknown>;
    const entry: ProjectNotify = {};
    if (isLevel(v.level)) entry.level = v.level;
    if (isProjectSound(v.sound)) entry.sound = v.sound;
    if (typeof v.mutedUntil === "number" && Number.isFinite(v.mutedUntil)) entry.mutedUntil = v.mutedUntil;
    out[name] = entry;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** `project`'s own entry, else the one of the project it was duplicated from. */
export function projectPolicy(
  map: ProjectNotifyMap | undefined,
  project: string,
  original?: string | null,
): ProjectNotify {
  return map?.[project] ?? (original ? map?.[original] : undefined) ?? {};
}

export function isMuted(policy: ProjectNotify, now: number): boolean {
  return policy.mutedUntil !== undefined && policy.mutedUntil > now;
}

/** The level in force at `now`: a mute is Off until it lifts. */
export function effectiveLevel(policy: ProjectNotify, now: number): ProjectNotifyLevel {
  return isMuted(policy, now) ? "off" : (policy.level ?? "all");
}

/** Whether news about this project may sound, show a banner or toast at
 *  `now`: under "only when it needs me", just what `needsYou`. */
export function allowsNews(policy: ProjectNotify, needsYou: boolean, now: number): boolean {
  const level = effectiveLevel(policy, now);
  if (level === "off") return false;
  return level === "all" || needsYou;
}

/** `map` with `project`'s entry set to `next`, ended mutes dropped everywhere.
 *  A copy keeps an entry that says nothing, since that's how it stops following
 *  its original; anything else drops it. Undefined once nothing is set, so the
 *  setting leaves the file. */
export function withProjectPolicy(
  map: ProjectNotifyMap | undefined,
  project: string,
  next: ProjectNotify | null,
  now: number,
  isCopy = false,
): ProjectNotifyMap | undefined {
  const out: ProjectNotifyMap = {};
  const tidy = (entry: ProjectNotify, keep: boolean): ProjectNotify | null => {
    const kept: ProjectNotify = {};
    if (entry.level && (entry.level !== "all" || keep)) kept.level = entry.level;
    if (entry.sound) kept.sound = entry.sound;
    if (entry.mutedUntil !== undefined && entry.mutedUntil > now) kept.mutedUntil = entry.mutedUntil;
    return keep || Object.keys(kept).length > 0 ? kept : null;
  };
  for (const [name, entry] of Object.entries(map ?? {})) {
    if (name === project) continue;
    const kept = tidy(entry, entry.level === "all");
    if (kept) out[name] = kept;
  }
  if (next) {
    const kept = tidy(isCopy && !next.level ? { ...next, level: "all" } : next, isCopy);
    if (kept) out[project] = kept;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** The soonest a mute in `map` lifts after `now`, if any is on. */
export function nextMuteEnd(map: ProjectNotifyMap | undefined, now: number): number | null {
  let soonest: number | null = null;
  for (const entry of Object.values(map ?? {})) {
    const until = entry.mutedUntil;
    if (until !== undefined && until > now && (soonest === null || until < soonest)) soonest = until;
  }
  return soonest;
}

/** Monday 9 AM, offered from Friday afternoon through Saturday: on Sunday
 *  it's tomorrow morning already. */
export function mondayMorning(now: number): number | null {
  const d = new Date(now);
  const day = d.getDay();
  if (day !== 6 && !(day === 5 && d.getHours() >= 12)) return null;
  return atClock(addDays(startOfDay(now), 8 - day), 9, 0);
}

const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: "long" });

/** "Today 6:10 PM" is just "6:10 PM"; otherwise the day leads. */
export function muteEndLabel(until: number, now: number): string {
  const offset = dayOffset(until, now);
  if (offset === 1) return `tomorrow ${clockLabel(until)}`;
  return shortWhenLabel(until, now);
}

export interface MutePreset {
  key: string;
  label: string;
  until: number;
}

/** The mutes the menu offers in one click. */
export function mutePresets(now: number): MutePreset[] {
  const morning = nextMorning(now);
  const presets: MutePreset[] = [
    { key: "1h", label: "For 1 hour", until: now + HOUR },
    { key: "5h", label: "For 5 hours", until: now + 5 * HOUR },
    {
      key: "morning",
      label: `Until ${dayOffset(morning, now) === 0 ? "" : "tomorrow, "}${clockLabel(morning)}`,
      until: morning,
    },
  ];
  const monday = mondayMorning(now);
  if (monday !== null) {
    presets.push({ key: "monday", label: `Until ${weekdayLong.format(monday)}, ${clockLabel(monday)}`, until: monday });
  }
  return presets;
}

/** What the project's row and menu say about it, or null when it's on as usual. */
export function notifyMarkText(policy: ProjectNotify, now: number): string | null {
  if (isMuted(policy, now)) return `Muted until ${muteEndLabel(policy.mutedUntil!, now)}`;
  if (policy.level === "off") return "Notifications off";
  if (policy.level === "waiting") return "Notifies only when it needs you";
  return null;
}
