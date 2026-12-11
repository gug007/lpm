import { useMemo } from "react";
import { cardView, normalizeCardLayout, type BoardCardLayout, type CardView } from "../boardCardLayout";
import { useSettingsStore } from "../store/settings";
import { useSidebarRowLayout } from "./useSidebarRowLayout";

// Kept by its contents, since every settings save reads the file afresh.
export function useBoardCardLayout(): BoardCardLayout {
  const saved = useSettingsStore((s) => JSON.stringify(s.boardCardLayout ?? null));
  return useMemo(() => normalizeCardLayout(JSON.parse(saved)), [saved]);
}

/** What every board card draws under its title. */
export function useBoardCardView(): CardView {
  const card = useBoardCardLayout();
  const sidebar = useSidebarRowLayout();
  return useMemo(() => cardView(card, sidebar), [card, sidebar]);
}
