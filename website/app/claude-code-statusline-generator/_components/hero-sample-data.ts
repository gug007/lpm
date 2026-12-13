import { CLAUDE_PRESETS } from "./claude-items";
import { CLAUDE_DEFAULTS } from "./claude-script";
import { CODEX_PRESETS } from "./codex-items";
import type { Agent } from "./layout-share-hash";
import type { LineSegment, LineSeparator } from "./line-segments";
import { claudeLine, claudeSeparator } from "./preview-claude-line";
import { CODEX_SEPARATOR, codexLine } from "./preview-codex-line";
import { SAMPLE_SCENARIO } from "./preview-scenarios";

export type HeroSample = {
  id: string;
  agent: Agent;
  label: string;
  separator: LineSeparator;
  segments: LineSegment[];
};

const codexUsage = CODEX_PRESETS.find((preset) => preset.id === "usage") ?? CODEX_PRESETS[0];

export const HERO_SAMPLES: HeroSample[] = [
  ...CLAUDE_PRESETS.slice(0, 3).map((preset) => ({
    id: `claude-${preset.id}`,
    agent: "claude" as const,
    label: preset.label,
    separator: claudeSeparator(CLAUDE_DEFAULTS),
    segments: claudeLine({ ...CLAUDE_DEFAULTS, items: preset.items }, SAMPLE_SCENARIO).segments,
  })),
  {
    id: `codex-${codexUsage.id}`,
    agent: "codex",
    label: codexUsage.label,
    separator: CODEX_SEPARATOR,
    segments: codexLine(codexUsage.items, true, SAMPLE_SCENARIO).segments,
  },
];
