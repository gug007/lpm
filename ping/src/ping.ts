// What a ping from lpm says (dailyping.rs builds it). Anything else is refused,
// so a stray request can't add rows of its own making.

export const STEPS = ["adding", "project", "service", "terminal", "agent", "phone"] as const;
export type Step = (typeof STEPS)[number];

export interface Ping {
  version: string;
  os: string;
  arch: string;
  kind: string;
  weekly: 0 | 1;
  monthly: 0 | 1;
  installs: 0 | 1;
  cohort: string;
  age: string;
  weeks: string;
  tracked: 0 | 1;
  steps: Record<Step, 0 | 1>;
}

export interface StepPing {
  version: string;
  os: string;
  step: Step;
  age: string;
}

export const REASONS = ["broken", "confusing", "missing", "elsewhere", "trying", "other"] as const;
export type Reason = (typeof REASONS)[number];

export interface Goodbye {
  version: string;
  os: string;
  reason: Reason;
  note: string;
}

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.]{1,24})?$/;
const ARCH = /^[a-z0-9_]{1,16}$/;
const COHORT = /^20\d\d-(?:0[1-9]|1[0-2])$/;
const OSES = new Set(["macos", "linux", "windows"]);
const KINDS = new Set(["desktop", "host"]);
// Days since lpm was installed, as the lower end of a group: 0, 1, 2–6, 7–13,
// 14–29 and 30 or more.
const AGES = new Set(["0", "1", "2", "7", "14", "30"]);
// Calendar weeks since the one lpm was installed in, the same way: 0 to 3,
// 4–7 and 8 or more. Only the first ping of a week says it.
const WEEKS = new Set(["0", "1", "2", "3", "4", "8"]);
// lpm's first release; an older lpm folder belonged to something else.
const FIRST_COHORT = "2026-03";
export const NOTE_MAX = 2000;

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

const noSteps = () => Object.fromEntries(STEPS.map((step) => [step, 0])) as Record<Step, 0 | 1>;

function oneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

// `s` lists the first steps taken, and an install that doesn't track them
// leaves it out; an empty `s` is one that has taken none yet.
function parseSteps(s: string | null): { tracked: 0 | 1; steps: Record<Step, 0 | 1> } | null {
  const steps = noSteps();
  if (s === null) return { tracked: 0, steps };
  for (const name of s ? s.split(",") : []) {
    if (!oneOf(STEPS, name) || steps[name]) return null;
    steps[name] = 1;
  }
  return { tracked: 1, steps };
}

export function parsePing(params: URLSearchParams, today: string): Ping | null {
  const get = (key: string) => params.get(key) ?? "";
  const flag = (key: string): 0 | 1 | null => (get(key) === "1" ? 1 : get(key) === "0" ? 0 : null);
  const [weekly, monthly, installs] = [flag("w"), flag("m"), flag("new")];
  const ping = {
    version: get("v"),
    os: get("os"),
    arch: get("arch"),
    kind: get("kind"),
    cohort: get("cohort"),
    age: get("age"),
    weeks: get("wk"),
  };
  const taken = parseSteps(params.get("s"));
  if (
    !VERSION.test(ping.version) ||
    !OSES.has(ping.os) ||
    !ARCH.test(ping.arch) ||
    !KINDS.has(ping.kind) ||
    !COHORT.test(ping.cohort) ||
    (ping.age !== "" && !AGES.has(ping.age)) ||
    (ping.weeks !== "" && !WEEKS.has(ping.weeks)) ||
    weekly === null ||
    monthly === null ||
    installs === null ||
    !taken
  ) {
    return null;
  }
  const month = today.slice(0, 7);
  const cohort = ping.cohort < FIRST_COHORT ? FIRST_COHORT : ping.cohort > month ? month : ping.cohort;
  return { ...ping, cohort, weekly, monthly, installs, ...taken };
}

export function parseStep(params: URLSearchParams): StepPing | null {
  const get = (key: string) => params.get(key) ?? "";
  const step = get("step");
  if (
    !VERSION.test(get("v")) ||
    !OSES.has(get("os")) ||
    !oneOf(STEPS, step) ||
    !AGES.has(get("age"))
  ) {
    return null;
  }
  return { version: get("v"), os: get("os"), step, age: get("age") };
}

// The page can be opened without the uninstaller's version and OS, so those
// are kept only when they look like lpm's; the reason has to be one it offers.
export function parseGoodbye(form: URLSearchParams): Goodbye | null {
  const get = (key: string) => form.get(key) ?? "";
  const reason = get("reason");
  if (!oneOf(REASONS, reason)) return null;
  const note = get("note")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, NOTE_MAX);
  return {
    version: VERSION.test(get("v")) ? get("v") : "",
    os: OSES.has(get("os")) ? get("os") : "",
    reason,
    note,
  };
}
