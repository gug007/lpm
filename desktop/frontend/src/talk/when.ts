import { textToPrompt } from "../composerValue";
import { defaultJobDraft, type JobDraft } from "../jobsFormat";
import { clockLabel, HOUR, whenLabel } from "../sendLater/time";
import type { Weekday } from "../weekdays";
import type { TalkKind, TalkPlan, TalkRepeat } from "./plan";

// When a plan runs, as its When row offers it: a new agent now or as an
// automation (once or repeating), a message now, after the agent's turn or at
// a time through Send later.
export type TalkWhenChoice = "now" | "done" | "once" | "daily" | "weekdays" | "weekly";

const SEND_CHOICES: { id: TalkWhenChoice; label: string }[] = [
  { id: "now", label: "Now" },
  { id: "done", label: "After its turn" },
  { id: "once", label: "At a time" },
];

const AGENT_CHOICES: { id: TalkWhenChoice; label: string }[] = [
  { id: "now", label: "Now" },
  { id: "once", label: "Once, at a time" },
  { id: "daily", label: "Every day" },
  { id: "weekdays", label: "Weekdays" },
  { id: "weekly", label: "Every week" },
];

const BY_JS_DAY: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WORK_DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri"];
const LABEL_MAX = 40;
const longWeekday = new Intl.DateTimeFormat(undefined, { weekday: "long" });

export function talkWhenChoices(kind: TalkKind): { id: TalkWhenChoice; label: string }[] {
  return kind === "send" ? SEND_CHOICES : AGENT_CHOICES;
}

export function talkWhenChoice(plan: Pick<TalkPlan, "when" | "repeat">): TalkWhenChoice {
  if (plan.when === "done") return "done";
  if (plan.when !== "at") return "now";
  return plan.repeat || "once";
}

export function talkWhenText(plan: Pick<TalkPlan, "when" | "at" | "repeat">, now = Date.now()): string {
  switch (talkWhenChoice(plan)) {
    case "now":
      return "Now";
    case "done":
      return "After its turn";
    case "once":
      return whenLabel(plan.at, now);
    case "daily":
      return `Every day at ${clockLabel(plan.at)}`;
    case "weekdays":
      return `Weekdays at ${clockLabel(plan.at)}`;
    case "weekly":
      return `Every ${longWeekday.format(plan.at)} at ${clockLabel(plan.at)}`;
  }
}

// A plan run later or again: a new agent's is saved as an automation, a
// message waits in Send later.
export function talkIsTimed(plan: Pick<TalkPlan, "when">): boolean {
  return plan.when !== "now";
}

function nextHour(now: number): number {
  const d = new Date(now + HOUR);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

export function withWhenChoice(plan: TalkPlan, choice: TalkWhenChoice, now = Date.now()): Partial<TalkPlan> {
  if (choice === "now" || choice === "done") return { when: choice, at: 0, repeat: "" };
  const at = plan.at > now ? plan.at : nextHour(now);
  return { when: "at", at, repeat: choice === "once" ? "" : (choice as TalkRepeat) };
}

const pad = (n: number) => String(n).padStart(2, "0");

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function clock24(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// A `datetime-local` field's value for `at`, and back.
export function localDateTimeValue(at: number): string {
  const d = new Date(at);
  return `${isoDate(d)}T${clock24(d)}`;
}

export function fromLocalDateTime(value: string): number | null {
  const at = new Date(value).getTime();
  return value && Number.isFinite(at) ? at : null;
}

// A `time` field's value for `at`, and `at` moved to another time of the same day.
export function clockValue(at: number): string {
  return clock24(new Date(at));
}

export function withClock(at: number, value: string): number | null {
  const [h, m] = value.split(":").map(Number);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  const d = new Date(at);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

// The time a repeating plan's field edits: the day alone for weekly, the
// clock alone otherwise.
export function talkWhenTakesDate(plan: Pick<TalkPlan, "when" | "repeat">): boolean {
  return plan.when === "at" && (plan.repeat === "" || plan.repeat === "weekly");
}

function automationLabel(plan: TalkPlan): string {
  const words = (plan.label || plan.prompt).replace(/\s+/g, " ").trim();
  if (words.length <= LABEL_MAX) return words;
  const cut = words.slice(0, LABEL_MAX);
  const space = cut.lastIndexOf(" ");
  return (space > 20 ? cut.slice(0, space) : cut).trim();
}

// The automation a timed new-agent plan is saved as: its project, place, agent
// and prompt, at its time once or on its days.
export function talkJobDraft(plan: TalkPlan): JobDraft {
  const at = new Date(plan.at);
  const draft = defaultJobDraft();
  draft.label = automationLabel(plan);
  draft.targets = [plan.project];
  draft.scheduleMode = "time";
  draft.time = clock24(at);
  if (plan.repeat === "") {
    draft.dayRule = "once";
    draft.onceDate = isoDate(at);
  } else {
    draft.dayRule = "week";
    draft.days =
      plan.repeat === "daily" ? [] : plan.repeat === "weekdays" ? [...WORK_DAYS] : [BY_JS_DAY[at.getDay()]];
  }
  draft.duplicateMode = plan.where === "here" ? "none" : plan.where;
  draft.runMode = "prompt";
  draft.prompt = textToPrompt(plan.prompt.trim());
  draft.agent = plan.agent;
  draft.model = plan.model;
  draft.effort = plan.effort;
  return draft;
}
