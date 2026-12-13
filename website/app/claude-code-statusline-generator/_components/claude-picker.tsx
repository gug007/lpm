"use client";

import { CLAUDE_DOT } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import {
  CLAUDE_GROUPS,
  CLAUDE_ITEMS,
  CLAUDE_ITEM_BY_ID,
  CLAUDE_PRESETS,
  CUSTOM_TEXT_ID,
  claudeItemsFor,
  type AnsiColor,
} from "./claude-items";
import { itemColor, previewText, type ClaudeOptions } from "./claude-script";
import { ItemPicker } from "./item-picker";
import { PickerColorSwatches } from "./picker-color-swatches";
import { PickerCustomText } from "./picker-custom-text";
import { claudeItemClass } from "./preview-claude-line";

export function ClaudePicker({
  options,
  onItemsChange,
  onColorChange,
  onCustomTextChange,
}: {
  options: ClaudeOptions;
  onItemsChange: (items: string[]) => void;
  onColorChange: (id: string, color: AnsiColor) => void;
  onCustomTextChange: (text: string) => void;
}) {
  const renderControls = (id: string, label: string) => {
    const item = CLAUDE_ITEM_BY_ID.get(id);
    if (!item) return null;
    return (
      <PickerColorSwatches
        label={label}
        value={itemColor(item, options)}
        onChange={(color) => onColorChange(id, color)}
      />
    );
  };

  const renderDetail = (id: string) => {
    const item = CLAUDE_ITEM_BY_ID.get(id);
    if (!item || id !== CUSTOM_TEXT_ID) return undefined;
    return (
      <PickerCustomText
        value={options.customText}
        colorClassName={claudeItemClass(item, options)}
        onChange={onCustomTextChange}
      />
    );
  };

  return (
    <ItemPicker
      rows={claudeItemsFor(options.items).map((item) => ({
        id: item.id,
        label: item.label,
        preview: previewText(item, options),
        previewClassName: claudeItemClass(item, options),
      }))}
      groups={CLAUDE_GROUPS.map((group) => ({
        label: group.label,
        items: CLAUDE_ITEMS.filter((item) => item.group === group.id).map((item) => ({
          id: item.id,
          label: item.label,
          description: item.description,
          sample: previewText(item, options),
        })),
      }))}
      accent={CLAUDE_DOT}
      starter={CLAUDE_PRESETS[0]}
      onChange={onItemsChange}
      renderControls={options.useColors ? renderControls : undefined}
      renderDetail={renderDetail}
    />
  );
}
