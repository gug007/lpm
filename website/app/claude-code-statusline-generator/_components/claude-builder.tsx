"use client";

import { memo, type Dispatch, type SetStateAction } from "react";
import { CLAUDE_PRESETS, type AnsiColor } from "./claude-items";
import { ClaudeOutput } from "./claude-output";
import { ClaudePicker } from "./claude-picker";
import { CLAUDE_DEFAULTS, type ClaudeOptions } from "./claude-script";
import { ClaudeStyleOptions } from "./claude-style-options";
import { LayoutBuilderShell } from "./layout-builder-shell";
import { LayoutPreviewActions } from "./layout-preview-actions";
import { encodeClaude } from "./layout-share-hash";
import { ClaudePresetLine } from "./picker-claude-preset-line";
import { PresetButtons } from "./preset-buttons";
import { claudeLine, claudeSeparator } from "./preview-claude-line";
import { PreviewPanel } from "./preview-panel";
import type { Scenario } from "./preview-scenarios";

export const ClaudeBuilder = memo(function ClaudeBuilder({
  options,
  setOptions,
}: {
  options: ClaudeOptions;
  setOptions: Dispatch<SetStateAction<ClaudeOptions>>;
}) {
  const set = <K extends keyof ClaudeOptions>(key: K, value: ClaudeOptions[K]) =>
    setOptions((prev) => (prev[key] === value ? prev : { ...prev, [key]: value }));
  const setItems = (items: string[]) => set("items", items);
  const setColor = (id: string, color: AnsiColor) =>
    setOptions((prev) =>
      prev.colors[id] === color ? prev : { ...prev, colors: { ...prev.colors, [id]: color } },
    );
  const lineFor = (scenario: Scenario) => claudeLine(options, scenario);
  const separator = claudeSeparator(options);

  return (
    <LayoutBuilderShell
      agent="claude"
      pick={
        <div className="space-y-6">
          <PresetButtons
            presets={CLAUDE_PRESETS}
            onPick={setItems}
            current={options.items}
            renderPreview={(items) => <ClaudePresetLine items={items} options={options} />}
          />
          <ClaudePicker
            options={options}
            onItemsChange={setItems}
            onColorChange={setColor}
            onCustomTextChange={(text) => set("customText", text)}
          />
        </div>
      }
      styleHint="Colors, icons and the mark between items."
      style={
        <ClaudeStyleOptions
          options={options}
          onUseColorsChange={(on) => set("useColors", on)}
          onIconsChange={(on) => set("icons", on)}
          onSeparatorChange={(id) => set("separator", id)}
        />
      }
      actions={
        <LayoutPreviewActions
          value={options}
          setValue={setOptions}
          defaults={CLAUDE_DEFAULTS}
          shareHash={encodeClaude(options)}
        />
      }
      preview={<PreviewPanel agent="claude" lineFor={lineFor} separator={separator} />}
      compactPreview={<PreviewPanel agent="claude" lineFor={lineFor} separator={separator} compact />}
      installHint="Save the script, then turn it on in Claude Code's settings."
      install={<ClaudeOutput options={options} />}
    />
  );
});
