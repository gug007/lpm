import { toast } from "./notifications/toast";
import { checkForUpdate } from "./store/updateCheck";

// Check for Updates on request: what it found, in a toast, and kept for the
// sidebar and Settings.
export async function checkForUpdates(): Promise<void> {
  try {
    const info = await checkForUpdate();
    if (info?.updateAvail) {
      toast(`lpm ${info.latestVersion} is available`);
    } else {
      toast("lpm is up to date");
    }
  } catch (err) {
    toast.error(String(err));
  }
}
