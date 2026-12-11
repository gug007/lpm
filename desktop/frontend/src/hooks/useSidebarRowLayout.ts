import { useMemo } from "react";
import { everyDetail, normalizeRowLayout, type SidebarRowLayout } from "../sidebarRowLayout";
import { useRowLayoutDialog } from "../store/rowLayoutDialog";
import { useSettingsStore } from "../store/settings";

// Kept by its contents, since every settings save reads the file afresh.
export function useSidebarRowLayout(): SidebarRowLayout {
  const saved = useSettingsStore((s) => JSON.stringify(s.sidebarRowLayout ?? null));
  return useMemo(() => normalizeRowLayout(JSON.parse(saved)), [saved]);
}

// The details to look up. While the Row builder is open that's all of them,
// so its tray can preview a detail before it's placed.
export function useRowFetchLayout(): SidebarRowLayout {
  const layout = useSidebarRowLayout();
  const building = useRowLayoutDialog((s) => s.open);
  return useMemo(() => (building ? everyDetail(layout) : layout), [layout, building]);
}
