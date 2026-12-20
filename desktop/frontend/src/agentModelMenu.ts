import {
  effortLabel,
  modelLabel,
  switchEfforts,
  ULTRACODE,
  ULTRACODE_OFF,
  type ModelPick,
  type SwitchableCLI,
} from "./agentModelSwitch";
import type { AICLI, AIEffortOption } from "./types";

// What each reasoning level actually buys you, in the CLI's own words — Claude's
// from `claude --model <m> -p "/effort help"`, Codex's from the rows of its
// "/model" picker. Kept verbatim rather than paraphrased: these are the
// descriptions the user sees in the agent itself, so the two surfaces agree.
const CLAUDE_EFFORT_BLURBS: Record<string, string> = {
  auto: "Use the default effort level for your model",
  low: "Quick, straightforward implementation",
  medium: "Balanced approach with standard testing",
  high: "Comprehensive implementation with extensive testing",
  xhigh: "Extended reasoning with thorough analysis",
  max: "Maximum capability with deepest reasoning",
  ultracode: "Dynamic workflows on every task, at any level, this session only",
};

const CODEX_EFFORT_BLURBS: Record<string, string> = {
  low: "Fast responses with lighter reasoning",
  medium: "Balances speed and reasoning depth for everyday tasks",
  high: "Greater reasoning depth for complex problems",
  xhigh: "Extra high reasoning depth for complex problems",
  max: "Consumes usage limits faster",
  ultra: "Consumes usage limits faster",
};

/** The one-line blurb for a level, or "" for one neither CLI describes. */
export function effortBlurb(cli: SwitchableCLI, effort: string): string {
  const table = cli === "claude" ? CLAUDE_EFFORT_BLURBS : CODEX_EFFORT_BLURBS;
  return table[effort] ?? "";
}

/** What a level does, in the agent's own words; "" is the agent's own default. */
export function levelBlurb(agent: AICLI, effort: string): string {
  if (!effort) return effortBlurb("claude", "auto");
  return agent === "claude" || agent === "codex" ? effortBlurb(agent, effort) : "";
}

// The level row's labels, short enough for every level of a CLI to share one
// line.
const SHORT_LEVELS: Record<string, string> = {
  medium: "Med",
  xhigh: "XHigh",
};

export function shortEffortLabel(effort: string, label: string): string {
  return SHORT_LEVELS[effort] ?? label;
}

// Levels kept off the menu's low-to-high track. Auto hands the choice back to
// the model, and an agent not started yet has "" for its own default, so neither
// has a place on the scale. Ultracode is workflow orchestration for this
// session on top of whatever level runs: a switch, not a step past Max, and it
// fills no step of its own.
const offScale = (level: string) => level === "" || level === "auto";
const MODES: ReadonlySet<string> = new Set([ULTRACODE.value]);

/** A CLI's levels as the menu lays them out: the Auto chip, the steps of the
 *  track in order, and the session modes listed under it. */
export interface LevelLayout {
  auto: AIEffortOption | null;
  steps: AIEffortOption[];
  modes: AIEffortOption[];
}

export function levelLayout(levels: AIEffortOption[]): LevelLayout {
  return {
    auto: levels.find((l) => offScale(l.value)) ?? null,
    steps: levels.filter((l) => !offScale(l.value) && !MODES.has(l.value)),
    modes: levels.filter((l) => MODES.has(l.value)),
  };
}

/** The track step a level fills to: the level itself, or none for a mode. */
export function levelStep(effort: string): string {
  return MODES.has(effort) ? "" : effort;
}

/** What turning Ultracode off picks. A running session leaves it with its level
 *  untouched; an agent not started yet goes back to its own default, the level
 *  an Ultracode launch would have run at. */
export function ultracodeOff(live: boolean): string {
  return live ? ULTRACODE_OFF : "";
}

/** What the menu's cursor points at: a model, and a level for it ("" = none). */
export interface MenuCursor {
  model: string;
  effort: string;
}

/** What committing the cursor sends, or null when it is what already runs. A
 *  level on the running model is a level change alone — re-sending "/model"
 *  would be noise in Claude's transcript, and Codex re-picks its current row on
 *  its own. */
export function menuCommit(cursor: MenuCursor, pick: ModelPick): Partial<ModelPick> | null {
  if (!cursor.model) return null;
  const running = cursor.model === pick.model;
  if (!cursor.effort) return running ? null : { model: cursor.model };
  if (running) return cursor.effort === pick.effort ? null : { effort: cursor.effort };
  return { model: cursor.model, effort: cursor.effort };
}

// Plain-English statement of what committing the cursor will send. The two CLIs
// differ in a way no menu layout can show on its own: picking a bare model
// leaves Claude's level alone, while Codex's picker confirms a level on every
// pass and so resets it to that model's default. Saying so before the click is
// the only way the difference is ever visible.
export function menuEffect(cli: SwitchableCLI, cursor: MenuCursor, pick: ModelPick): string {
  const want = menuCommit(cursor, pick);
  if (!want) return "";
  const model = modelLabel(cli, cursor.model);
  if (want.effort) {
    const level = effortLabel(cli, cursor.model, want.effort);
    return want.model ? `Switch to ${model} at ${level}` : `Set level to ${level}, staying on ${model}`;
  }
  if (cli === "codex") return `Switch to ${model} at its default level`;
  // Claude keeps the level across a model switch, but only when the new model
  // takes it: Haiku has no Ultracode, and Claude clamps without saying to what.
  const keeps = !pick.effort || switchEfforts(cli, cursor.model).some((e) => e.value === pick.effort);
  return keeps
    ? `Switch to ${model}, leaving the level alone`
    : `Switch to ${model} — it has no ${effortLabel(cli, pick.model, pick.effort)}`;
}
