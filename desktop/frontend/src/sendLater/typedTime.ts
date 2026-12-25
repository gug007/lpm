import type { ScheduledPromptKind } from "../store/sendLater";
import { clockChoice, type LastChoice } from "./lastChoice";
import { parseWhen } from "./time";

// A moment named in words in the Send later field, and how to remember it.
export interface TypedTime {
  at: number;
  kind: Extract<ScheduledPromptKind, "time" | "limit">;
  choice: LastChoice | null;
}

const LIMIT_WORDS = /^(reset|resets|limit|limit reset|when (the )?limit resets)$/i;
const TYPED_DELAY = /^(in\s+)?\d+(\.\d+)?\s*(d|h|m)/i;
const CLOCK_WORDS = /(am|pm|:)/i;

// Null when the words name no moment. `limitAt` is when the usage limit resets,
// so "reset" works where that pick is offered.
export function readTyped(text: string, limitAt: number | null, now: number): TypedTime | null {
  const typed = text.trim();
  if (limitAt !== null && LIMIT_WORDS.test(typed)) return { at: limitAt, kind: "limit", choice: null };
  const at = parseWhen(typed, now);
  if (at === null) return null;
  const delay = TYPED_DELAY.test(typed) && !CLOCK_WORDS.test(typed);
  return { at, kind: "time", choice: delay ? { kind: "delay", ms: at - now } : clockChoice(at) };
}
