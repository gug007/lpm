export interface SettingsSearchState {
  query: string;
  // The result opened last from the search, by its entry's id.
  opened: string | null;
}

export const NO_SETTINGS_SEARCH: SettingsSearchState = { query: "", opened: null };
