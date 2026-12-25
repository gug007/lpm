import { useEffect } from "react";
import { create } from "zustand";
import type { View } from "./app";

type SettingsPageView =
  | "settings"
  | "global-config"
  | "claude-statusline"
  | "codex-statusline"
  | "commit-instructions"
  | "pr-instructions"
  | "branch-instructions"
  | "template";

// Every view that isn't Settings or one of the pages it opens, by name. A new
// view must land here or in SettingsPageView, or it would draw under Settings.
const APP_VIEWS: Partial<Record<View, string>> = {
  projects: "Projects",
  board: "Board",
  terminals: "Terminals",
  stats: "Stats",
  ports: "Ports",
  archive: "Archive",
  disk: "Disk space",
  lessons: "Lessons",
  gallery: "Gallery",
  todos: "To-dos",
  scheduled: "Automations",
  shared: "Shared tab",
} satisfies Record<Exclude<View, SettingsPageView>, string>;

export function isSettingsView(view: View): boolean {
  return !(view in APP_VIEWS);
}

export function settingsReturnLabel(view: View): string {
  return APP_VIEWS[view] ?? "Projects";
}

// The view Settings was opened from, which leaving it goes back to.
export const useSettingsReturn = create<{ from: View }>(() => ({ from: "projects" }));

export function useTrackSettingsReturn(view: View): void {
  useEffect(() => {
    if (!isSettingsView(view)) useSettingsReturn.setState({ from: view });
  }, [view]);
}
