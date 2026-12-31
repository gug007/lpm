import { useAppStore, type View } from "./store/app";
import { useSettingsReturn } from "./store/settingsReturn";
import { NO_SETTINGS_SEARCH, type SettingsSearchState } from "./store/settingsSearch";

// The machine and the search Settings had when one of its settings led to
// another page of the app.
let left: { settingsMachine: string | null; settingsSearch: SettingsSearchState } | null = null;

/** Called before Settings opens `view`, so that page can lead back to it. */
export function visitFromSettings(view: View): void {
  const { settingsMachine, settingsSearch } = useAppStore.getState();
  left = { settingsMachine, settingsSearch };
  useSettingsReturn.setState({ visiting: view });
}

/** Settings as it was left, its search included. */
export function backToSettings(): void {
  const { settingsMachine, settingsSearch } = left ?? { settingsMachine: null, settingsSearch: NO_SETTINGS_SEARCH };
  useAppStore.setState({ view: "settings", settingsMachine, settingsSearch });
}
