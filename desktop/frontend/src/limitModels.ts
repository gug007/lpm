import { AI_CLI_OPTIONS } from "./types";

export interface ClaudeModelChoice {
  value: string;
  label: string;
}

/** The Claude models by name, strongest first; the composer's own list. */
const MODELS: ClaudeModelChoice[] = (
  AI_CLI_OPTIONS.find((o) => o.value === "claude")?.models ?? []
).filter((m) => m.value);

const named = (value: string) => MODELS.find((m) => m.value === value);

/** The Claude models left for a run or a tab that hit one model's weekly
 *  limit, the one to offer first at the front: Opus, or Sonnet once Opus ran
 *  out. The phone is told the same first one (other_model in limit_ways.rs). */
export function claudeModelsLeft(ranOut?: string): ClaudeModelChoice[] {
  const out = (ranOut ?? "").toLowerCase();
  const first = named(out === "opus" ? "sonnet" : "opus")!;
  return [first, ...MODELS.filter((m) => m.value !== out && m !== first)];
}

export const otherClaudeModel = (ranOut?: string): ClaudeModelChoice => claudeModelsLeft(ranOut)[0];

/** The one of those a phone asked for by its value. */
export const claudeModelChoice = (value: string): ClaudeModelChoice => named(value) ?? named("opus")!;
