import { CUSTOM_TEXT_ID, ansiClassName, claudeItemsFor, type ClaudeItem } from "./claude-items";
import { itemColor, previewText, separatorText, type ClaudeOptions } from "./claude-script";
import type { LineSeparator, PreviewLine } from "./line-segments";
import type { Scenario } from "./preview-scenarios";

const contextBar = (ctx: number) => {
  const filled = ctx > 100 ? 10 : Math.floor(ctx / 10);
  return "█".repeat(filled) + "░".repeat(10 - filled);
};

function scenarioValue(item: ClaudeItem, scenario: Scenario) {
  if (item.value === "$ctx") return scenario.ctx === null ? "" : String(scenario.ctx);
  if (item.value === "$bar") return scenario.ctx === null ? "" : contextBar(scenario.ctx);
  return scenario.claude[item.id] ?? item.sample;
}

function scenarioText(item: ClaudeItem, options: ClaudeOptions, scenario: Scenario) {
  if (item.id === CUSTOM_TEXT_ID) return previewText(item, options);
  const value = scenarioValue(item, scenario);
  if (!value) return "";
  const ctx = scenario.ctx === null ? "" : String(scenario.ctx);
  return previewText(
    { ...item, sample: value, suffix: item.suffix?.replace("$ctx", ctx) },
    options,
  );
}

export const claudeItemClass = (item: ClaudeItem, options: ClaudeOptions) =>
  ansiClassName(options.useColors ? itemColor(item, options) : "default");

export function claudeLine(options: ClaudeOptions, scenario: Scenario): PreviewLine {
  const items = claudeItemsFor(options.items);
  const texts = items.map((item) => scenarioText(item, options, scenario));
  const segments = items
    .map((item, index) => ({ id: item.id, text: texts[index], className: claudeItemClass(item, options) }))
    .filter((segment) => segment.text);
  const hidden = items
    .filter((item, index) => item.id !== CUSTOM_TEXT_ID && !texts[index])
    .map((item) => item.label);
  return {
    segments,
    hidden,
    empty: hidden.length
      ? "Nothing to show yet. Your items appear once they have a value."
      : "Pick an item to build your status line.",
  };
}

export const claudeSeparator = (options: ClaudeOptions): LineSeparator => ({
  text: separatorText(options),
  className: ansiClassName(options.useColors ? "dim" : "default"),
});
