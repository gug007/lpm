import type { SettingsSearchEntry } from "../../settings-registry";
import { pageOf } from "../../settingsSearchHits";
import type { SettingsTab, View } from "../../store/app";
import type { PaletteItem } from "../types";

export interface SettingActs {
  row: (tab: SettingsTab, id: string) => void;
  view: (view: View) => void;
}

// Every row Settings' own search finds, opened on its page with the row
// flashed, as a Settings search result is. Never shown before a word is typed.
export function settingItems(entries: readonly SettingsSearchEntry[], acts: SettingActs): PaletteItem[] {
  return entries.map((entry) => ({
    id: `setting:${entry.id}`,
    kind: "setting",
    title: entry.label,
    detail: pageOf(entry),
    keywords: `${entry.description ?? ""} ${(entry.keywords ?? []).join(" ")}`,
    open:
      entry.kind === "row"
        ? { label: "Open", run: () => acts.row(entry.tab, entry.id) }
        : { label: "Open", run: () => acts.view(entry.view) },
  }));
}
