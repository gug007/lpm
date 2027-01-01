import { FocusMainWindow } from "../../../bridge/commands";
import { IS_MIRROR_WINDOW } from "../../mirror";
import type { SettingsRowId } from "../../settings-registry";
import { useAppStore } from "../../store/app";
import { revealSettingsRow } from "./revealSettingsRow";

const VIEW = "read-aloud-settings:";

/** Opens Settings at a Text to Speech row. Settings lives in the main window,
 *  so a detached one asks for it there. */
export function openReadAloudSettings(row: SettingsRowId): void {
  if (IS_MIRROR_WINDOW) {
    void FocusMainWindow(undefined, `${VIEW}${row}`).catch(() => {});
    return;
  }
  const { setView, setSettingsTab } = useAppStore.getState();
  setView("settings");
  setSettingsTab("tts");
  revealSettingsRow(row);
}

/** Opens it when `view` asks for it. False when it names another page. */
export function openReadAloudView(view: string): boolean {
  if (!view.startsWith(VIEW)) return false;
  openReadAloudSettings(view.slice(VIEW.length) as SettingsRowId);
  return true;
}
