import { toast } from "./notifications/toast";
import { checkForUpdate, useUpdateCheck, type UpdateInfo } from "./store/updateCheck";
import { useUpdateInstallState } from "./store/updateInstall";
import { offerAgain } from "./store/updatePutOff";
import { messageOf } from "./undoTurn/undoTurn";

const TOAST_ID = "update-check";

let checking: Promise<void> | null = null;

/** An update already on its way, which a check has nothing to add to. */
function tellUnderway(): boolean {
  const { active, phase, scheduled } = useUpdateInstallState.getState();
  if (active) {
    const info = useUpdateCheck.getState().info;
    const version = info?.updateAvail ? `lpm ${info.latestVersion}` : "The new lpm";
    toast.info("lpm is already updating", {
      id: TOAST_ID,
      description:
        phase === "installing"
          ? `${version} is downloaded and installing. lpm restarts in a moment.`
          : `${version} is downloading. lpm restarts once it's ready.`,
    });
    return true;
  }
  if (scheduled) {
    toast.info(`lpm ${scheduled.version} installs when done`, {
      id: TOAST_ID,
      description: scheduled.waiting ? `Waiting for ${scheduled.waiting}.` : undefined,
    });
    return true;
  }
  return false;
}

function newestText(info: UpdateInfo): string {
  return info.rollbackAvail && info.channel === "stable"
    ? `You have ${info.currentVersion}, newer than the latest stable version.`
    : `${info.currentVersion} is the newest version.`;
}

async function answer(): Promise<void> {
  try {
    const info = await checkForUpdate();
    if (info?.updateAvail) {
      offerAgain();
      toast(`lpm ${info.latestVersion} is available`, { id: TOAST_ID });
    } else toast.success("lpm is up to date", { id: TOAST_ID, description: info ? newestText(info) : undefined });
  } catch (err) {
    toast.error("Couldn't check for updates", { id: TOAST_ID, description: messageOf(err) });
  }
}

/** Check for Updates on request, from the macOS menu, the app menu or ⌘K: it
 *  always answers, in one notice, and keeps what it found for the sidebar and
 *  Settings, an offer put off included. Asked again meanwhile, it shows the check already running. */
export function checkForUpdates(): Promise<void> {
  if (tellUnderway()) return Promise.resolve();
  toast.loading("Checking for updates…", { id: TOAST_ID });
  checking ??= answer().finally(() => {
    checking = null;
  });
  return checking;
}
