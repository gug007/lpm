import { machineWords } from "./machineWords";
import { platform as currentPlatform, type Platform } from "./platform";

// Off macOS the app belongs to its installer, so Remove cleans up what lpm put
// on the machine and the copy says where to finish.

export function removeAppDescription(p: Platform = currentPlatform): string {
  if (p === "macos") {
    return `Uninstall lpm and everything it installed on ${machineWords(true).thisMachine}`;
  }
  return "Remove lpm's command line tool, agent skills and hooks before you uninstall it";
}

// What "Also delete" erases: the whole ~/.lpm folder (uninstall.rs), on macOS only.
export const DELETE_DATA_GOES =
  "Deletes all of lpm's data for good: notes, to-dos, agent memory, settings, project configurations, sign-ins and history. It doesn't go to the Trash.";
export const DELETE_DATA_STAYS =
  "Your notes key stays in the Keychain, and copies lpm made before an import or a sync stay in your home folder, in .lpm.backup folders.";

export function removeAppConfirmText(p: Platform = currentPlatform): string {
  const finish =
    p === "windows"
      ? "in Settings > Apps > Installed apps"
      : "with your package manager, or delete the AppImage";
  return (
    `lpm's command line tool, agent skills and hooks will be removed from ` +
    `${machineWords(false).thisMachine}, and running projects will be stopped. ` +
    `Then uninstall the app itself ${finish}. Your settings and project folders are kept.`
  );
}
