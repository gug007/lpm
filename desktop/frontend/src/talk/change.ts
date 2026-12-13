import { joinWords } from "../jobsScheduleRules";
import type { TalkPlan } from "./plan";

// The parts of a plan a change can touch, as the card's subtitle names them.
const FIELDS: { words: string; changed: (a: TalkPlan, b: TalkPlan) => boolean }[] = [
  { words: "the kind of plan", changed: (a, b) => a.kind !== b.kind },
  { words: "the project", changed: (a, b) => a.project !== b.project },
  { words: "where it runs", changed: (a, b) => a.where !== b.where },
  { words: "the name", changed: (a, b) => a.label.trim() !== b.label.trim() },
  { words: "the agent", changed: (a, b) => a.agent !== b.agent || a.tab !== b.tab },
  { words: "the model", changed: (a, b) => a.model !== b.model || a.effort !== b.effort },
  { words: "when", changed: (a, b) => a.when !== b.when || a.at !== b.at || a.repeat !== b.repeat },
  { words: "the day", changed: (a, b) => a.nextOn !== b.nextOn },
  { words: "the steps", changed: (a, b) => JSON.stringify(a.steps) !== JSON.stringify(b.steps) },
  { words: "the prompt", changed: (a, b) => a.prompt.trim() !== b.prompt.trim() },
];

// What a said change did to the plan, for the card's subtitle.
export function talkChangeSummary(before: TalkPlan, after: TalkPlan): string {
  if (before.kind !== after.kind) return after.kind === "parts" ? "Added to the plan" : "Changed the kind of plan";
  const a = before.parts ?? [];
  const b = after.parts ?? [];
  if (before.kind === "parts" && a.length !== b.length) return b.length > a.length ? "Added to the plan" : "Took part of the plan out";
  const pairs: [TalkPlan, TalkPlan][] = before.kind === "parts" ? a.map((p, i) => [p, b[i]]) : [[before, after]];
  const words = FIELDS.filter((f) => pairs.some(([x, y]) => x.kind !== y.kind || f.changed(x, y))).map((f) => f.words);
  return words.length ? `Changed ${joinWords(words)}` : "Nothing changed";
}
