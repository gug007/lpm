"use client";

import { CODEX_DOT } from "@/app/claude-code-codex-token-usage/_components/page-styles";
import {
  CODEX_GROUPS,
  CODEX_ITEMS,
  CODEX_PRESETS,
  codexItemsFor,
  type CodexItem,
} from "./codex-items";
import { ItemPicker } from "./item-picker";

const badgeOf = (item: CodexItem) => (item.enterprise ? "Enterprise" : undefined);

const GROUPS = CODEX_GROUPS.map((group) => ({
  label: group.label,
  items: CODEX_ITEMS.filter((item) => item.group === group.id).map((item) => ({
    id: item.id,
    label: item.label,
    description: item.description,
    sample: item.sample,
    badge: badgeOf(item),
  })),
}));

export function CodexPicker({
  items,
  onChange,
}: {
  items: string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <ItemPicker
      rows={codexItemsFor(items).map((item) => ({
        id: item.id,
        label: item.label,
        preview: item.sample,
        badge: badgeOf(item),
      }))}
      groups={GROUPS}
      accent={CODEX_DOT}
      searchable
      starter={CODEX_PRESETS[0]}
      onChange={onChange}
    />
  );
}
