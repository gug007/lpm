import { FocusMainWindow } from "../bridge/commands";
import { IS_MIRROR_WINDOW } from "./mirror";
import { useAppStore, type View } from "./store/app";

// From a detached window, the main window comes forward on the page.
export function openMainView(view: View): void {
  if (IS_MIRROR_WINDOW) void FocusMainWindow(undefined, view);
  else useAppStore.getState().setView(view);
}
