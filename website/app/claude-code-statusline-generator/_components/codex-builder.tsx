"use client";

import { memo, type Dispatch, type SetStateAction } from "react";
import { CODEX_DEFAULTS, CODEX_PRESETS, type CodexState } from "./codex-items";
import { CodexOutput } from "./codex-output";
import { CodexPicker } from "./codex-picker";
import { LayoutBuilderShell } from "./layout-builder-shell";
import { LayoutPreviewActions } from "./layout-preview-actions";
import { encodeCodex } from "./layout-share-hash";
import { LayoutStyleCard } from "./layout-style-card";
import { LayoutToggle } from "./layout-toggle";
import { CodexPresetLine } from "./picker-codex-preset-line";
import { PresetButtons } from "./preset-buttons";
import { CODEX_SEPARATOR, codexLine } from "./preview-codex-line";
import { PreviewPanel } from "./preview-panel";
import type { Scenario } from "./preview-scenarios";

export const CodexBuilder = memo(function CodexBuilder({
  state,
  setState,
}: {
  state: CodexState;
  setState: Dispatch<SetStateAction<CodexState>>;
}) {
  const setItems = (items: string[]) =>
    setState((prev) => (prev.items === items ? prev : { ...prev, items }));
  const setUseColors = (useColors: boolean) =>
    setState((prev) => (prev.useColors === useColors ? prev : { ...prev, useColors }));
  const lineFor = (scenario: Scenario) => codexLine(state.items, state.useColors, scenario);

  return (
    <LayoutBuilderShell
      agent="codex"
      pick={
        <div className="space-y-6">
          <PresetButtons
            presets={CODEX_PRESETS}
            onPick={setItems}
            current={state.items}
            renderPreview={(items) => <CodexPresetLine items={items} useColors={state.useColors} />}
          />
          <CodexPicker items={state.items} onChange={setItems} />
        </div>
      }
      styleHint="Codex draws the line in its own theme colors."
      style={
        <LayoutStyleCard>
          <LayoutToggle
            label="Theme colors"
            checked={state.useColors}
            onChange={setUseColors}
            description={
              state.useColors ? (
                "Items use the colors of your Codex theme."
              ) : (
                <>
                  Plain text. Adds{" "}
                  <code className="font-mono text-[0.95em] text-gray-700 dark:text-gray-300">
                    status_line_use_colors = false
                  </code>
                  .
                </>
              )
            }
          />
        </LayoutStyleCard>
      }
      actions={
        <LayoutPreviewActions
          value={state}
          setValue={setState}
          defaults={CODEX_DEFAULTS}
          shareHash={encodeCodex(state)}
        />
      }
      preview={<PreviewPanel agent="codex" lineFor={lineFor} separator={CODEX_SEPARATOR} />}
      compactPreview={
        <PreviewPanel agent="codex" lineFor={lineFor} separator={CODEX_SEPARATOR} compact />
      }
      installHint="Add the lines to config.toml, or try them in one session."
      install={<CodexOutput items={state.items} useColors={state.useColors} />}
    />
  );
});
