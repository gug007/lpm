import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { MACHINE } from "./machineWords";
import { toast } from "./notifications/toast";
import { noAnswerReason } from "./peer/noAnswer";
import { trashName } from "./platform";
import { sentence } from "./remoteStatus";
import { useAppStore } from "./store/app";
import { openFirstSync, type FirstSyncEnd } from "./store/firstSyncs";
import type { SyncDone } from "./syncApi";

/// Says how a first sync ended to whoever isn't looking at its dialog. A failure
/// stays up until it's closed.
export function tellFirstSyncEnd({ done, shown }: FirstSyncEnd, aliasOf: (slug: string) => string) {
  const { source } = done;
  const macName = source ? aliasOf(source.slug) : MACHINE.anotherMachine;
  const name = source?.remoteName ?? done.project ?? "";
  if (done.ok) {
    toast.success(`Syncing ${done.project ?? name} from ${macName}${done.branch ? ` on ${done.branch}` : ""}`, {
      description: seedDescription(done),
    });
    return;
  }
  tellFolderLeft(done);
  // Without one, it was cancelled.
  if (!done.error || shown) return;
  const copy = done.project && displayNameForProjectName(done.project, useAppStore.getState().projects);
  toast.error(done.kept && copy ? `Couldn't finish setting up ${copy}` : `Couldn't sync ${name} from ${macName}`, {
    description: noAnswerReason(done.error, macName),
    action: source && { label: "Try again", onClick: () => void openFirstSync(source) },
  });
}

function tellFolderLeft({ folder, project }: SyncDone) {
  if (!folder) return;
  if (folder.trashed) {
    toast.info(`Moved ${project} to the ${trashName()}`, {
      description: "It may hold work of yours, so it wasn't deleted.",
    });
  } else {
    toast.error(`${project}'s folder is still here`, {
      description: `It's at ${folder.path}. ${sentence(folder.reason)}`.trim(),
    });
  }
}

// Dependencies and configuration never travel over git, so a first sync takes them
// from a local project of the same name when there is one. Always said out loud:
// files appearing from another folder should never be a silent surprise.
function seedDescription(done: SyncDone): string | undefined {
  if (!done.twin) {
    return "Ignored files like node_modules didn't travel — install them before running it.";
  }
  const count = done.seeded ?? 0;
  const what = count === 1 ? "1 ignored item" : `${count} ignored items`;
  return count > 0
    ? `Took ${what} and its configuration from ${done.twin}.`
    : `Configuration comes from ${done.twin}.`;
}
