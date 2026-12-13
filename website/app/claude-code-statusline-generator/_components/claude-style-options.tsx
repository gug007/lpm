"use client";

import { SEPARATORS } from "./claude-items";
import type { ClaudeOptions } from "./claude-script";
import { LayoutColorDots } from "./layout-color-dots";
import { LayoutSeparatorSample } from "./layout-separator-sample";
import { LayoutStyleCard } from "./layout-style-card";
import { LayoutToggle } from "./layout-toggle";
import { OptionSwitch } from "./option-switch";

const SEPARATOR_OPTIONS = SEPARATORS.map((entry) => ({
  id: entry.id,
  name: entry.name,
  label: <LayoutSeparatorSample char={entry.char} />,
}));

export function ClaudeStyleOptions({
  options,
  onUseColorsChange,
  onIconsChange,
  onSeparatorChange,
}: {
  options: ClaudeOptions;
  onUseColorsChange: (on: boolean) => void;
  onIconsChange: (on: boolean) => void;
  onSeparatorChange: (id: string) => void;
}) {
  return (
    <LayoutStyleCard>
      <LayoutToggle
        label="Colors"
        checked={options.useColors}
        onChange={onUseColorsChange}
        description={
          options.useColors
            ? "Each item in its own color. Change one next to the item in step 1."
            : "Plain text. Per-item colors are hidden while this is off."
        }
        aside={<LayoutColorDots on={options.useColors} />}
      />
      <LayoutToggle
        label="Icons"
        checked={options.icons}
        onChange={onIconsChange}
        description={
          <>
            An emoji before each item, like <span className="whitespace-nowrap">📁 lpm</span> or{" "}
            <span className="whitespace-nowrap">🌿 main</span>.
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Separator</p>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">Between items</p>
        </div>
        <OptionSwitch
          label="Separator"
          value={options.separator}
          options={SEPARATOR_OPTIONS}
          onChange={onSeparatorChange}
          className="grid w-full grid-cols-5 sm:inline-flex sm:w-auto"
        />
      </div>
    </LayoutStyleCard>
  );
}
