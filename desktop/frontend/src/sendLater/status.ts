import { isWhenDone, waitsOn, type AfterTab, type AfterTabs, type ScheduledPrompt, type SendLaterHold } from "../store/sendLater";
import { repeatLabel } from "./repeat";
import { countdownLabel, shortWhenLabel } from "./time";

// What a prompt queued for "when done" waits on: the agent, or for a plain
// shell, the command running in it.
export function whenDoneSubject(agent: string, terminalLabel: string): string {
  const label = terminalLabel || "the agent";
  return agent ? label : `the command in ${label}`;
}

// What Send when done says for a terminal: the toast once a prompt is queued,
// and the hint on its menu item. `after`: the other tabs the prompt waits on.
export function whenDoneCopy(agent: string, terminalLabel: string, after?: AfterTabs): { queued: string; hint: string } {
  const subject = waitSubject({ agent, terminalLabel, after });
  return { queued: `Sends when ${finishes(subject, waitsOn({ after }))}`, hint: `Waits for ${subject} to finish, then sends` };
}

// "Queued" for a prompt waiting on its agent, "Scheduled" for one set for a time.
export function promptNoun(item: Pick<ScheduledPrompt, "kind">): string {
  return isWhenDone(item) ? "Queued" : "Scheduled";
}

// What a prompt waits on: its own tab's agent, or for one `lpm when-done`
// queued, the other tabs still `left`: by name when it is one, else how many.
export function waitSubject(
  item: Pick<ScheduledPrompt, "agent" | "terminalLabel" | "after">,
  left: readonly AfterTab[] = waitsOn(item),
): string {
  if (left.length === 0) return whenDoneSubject(item.agent, item.terminalLabel);
  return left.length > 1 ? `${left.length} tabs` : tabName(left[0]);
}

const tabName = (tab: AfterTab) => tab.label || "the other agent";
const finishes = (subject: string, left: readonly AfterTab[]) => `${subject} ${left.length > 1 ? "finish" : "finishes"}`;

type HoldTitle = (label: string, subject: string) => string;

const HOLD_TITLES: Partial<Record<SendLaterHold, HoldTitle>> = {
  asking: (label) => `Waiting for your answer in ${label}`,
  panel: (label) => `${label} has something open in the terminal`,
  away: (label) => `Waiting for ${label} to open`,
  starting: (label) => `Waiting for ${label} to start`,
  settling: (label) => `Waiting for ${label} to start`,
  problem: (_, subject) => `Paused · ${subject} hit a problem`,
  stopped: (_, subject) => `Paused · You stopped ${subject}`,
  gone: (_, subject) => `Paused · ${subject} was closed`,
  upload: () => "An image didn't upload · trying again",
};

// The holds that say more than that a tab's agent is still at its turn.
// "Settling" isn't one: every turn's end passes it.
const QUEUE_HOLDS: ReadonlySet<SendLaterHold> = new Set(["problem", "asking", "panel", "starting", "away", "upload"]);

const SEND_ANYWAY = "Send now sends it anyway";

export type PromptTone = "scheduled" | "waiting" | "missed";

export interface PromptStatus {
  tone: PromptTone;
  // What the prompt is doing, in a few words: its time, or why it's waiting.
  title: string;
  // The time it was set for, when the title doesn't already say it.
  detail: string | null;
}

// `left`: of the other tabs the prompt waits on, the ones it still does.
export function promptStatus(
  item: ScheduledPrompt,
  hold: SendLaterHold | undefined,
  now: number,
  left: readonly AfterTab[] = waitsOn(item),
): PromptStatus {
  const label = item.terminalLabel || "the agent";
  const whenDone = isWhenDone(item);
  const subject = left.length ? tabName(left[0]) : label;
  if (item.state === "missed") {
    const title = whenDone
      ? `Missed · lpm closed before ${item.after ? waitSubject(item) : label} finished`
      : `Missed · was due ${shortWhenLabel(item.dueAt, now)}`;
    return { tone: "missed", title, detail: null };
  }
  if (item.state === "due") {
    if (item.editing) {
      return { tone: "waiting", title: "Goes out once you've edited it", detail: `due ${shortWhenLabel(item.dueAt, now)}` };
    }
    if (item.paused) hold = "stopped";
    const held = hold && HOLD_TITLES[hold];
    const title = held
      ? held(label, subject)
      : whenDone
        ? `Next, when ${finishes(waitSubject(item, left), left)}`
        : `Waiting for ${label} to finish`;
    const detail =
      hold === "problem" || hold === "gone" || hold === "stopped"
        ? SEND_ANYWAY
        : whenDone
          ? `queued ${shortWhenLabel(item.createdAt, now)}`
          : `due ${shortWhenLabel(item.dueAt, now)} · sends when it's ready`;
    return { tone: "waiting", title, detail };
  }
  const every = repeatLabel(item.repeatMs);
  return {
    tone: "scheduled",
    title: `${shortWhenLabel(item.dueAt, now)} · ${countdownLabel(item.dueAt, now)}`,
    detail: every ? `Repeats ${every}` : null,
  };
}

// What heads the prompts queued behind a tab's agent, whether something other
// than its turn holds them, and whether Resume lets them go. They go in order,
// so the first one's hold is the one that counts.
export function queueHeading(
  items: readonly ScheduledPrompt[],
  holds: Record<string, SendLaterHold>,
  label: string,
): { text: string; paused: boolean; resumable?: boolean } {
  const name = label || "the agent";
  if (items.some((item) => item.paused)) {
    return { text: `${items.length} queued · ${HOLD_TITLES.stopped!(name, name)}`, paused: true, resumable: true };
  }
  const hold = items[0] && holds[items[0].id];
  if (!hold || !QUEUE_HOLDS.has(hold)) {
    return { text: `${items.length} queued for when ${name} is done`, paused: false };
  }
  const how = hold === "problem" ? ` · ${SEND_ANYWAY}` : "";
  return { text: `${items.length} queued · ${HOLD_TITLES[hold]!(name, name)}${how}`, paused: true };
}

const TONE_RANK: Record<PromptTone, number> = { waiting: 0, missed: 1, scheduled: 2 };

// The tone a mark shows for several prompts: the one that most needs the eye.
export function strongestTone(tones: PromptTone[]): PromptTone | null {
  if (tones.length === 0) return null;
  return tones.reduce((a, b) => (TONE_RANK[b] < TONE_RANK[a] ? b : a));
}
