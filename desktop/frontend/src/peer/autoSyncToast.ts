import { MACHINE, type machineWords } from "../machineWords";
import { syncItemLabel, type SyncItem } from "./syncItems";

// Pure decision for what (if anything) an auto-sync run should tell the user.
//
// Auto-sync runs unattended, so the only runs worth interrupting for are the two
// that need a human to know: a both-sides change (resolved automatically, backup
// kept) and a failure. Clean runs — the vast majority, including the empty no-ops
// after applying a remote change and the periodic anti-entropy passes — say
// nothing. Errors are throttled per peer so a persistently failing peer can't spam
// a toast every run; conflicts are rare (a conflict resolves once, then the pair
// converges) so they always surface.

export interface AutoSyncResult {
  slug: string;
  applied: number;
  pushed: number;
  errors: string[];
  // What changed on both, and which way it went: `toLocal` kept the other one's.
  conflicts: SyncItem[];
  // What this computer had before it took anything, empty when it took nothing.
  backupPath: string;
}

export type AutoSyncToast =
  | { kind: "conflict"; message: string; description: string; backupPath?: string }
  | { kind: "error"; message: string }
  | null;

/// Minimum gap between error toasts for one peer.
export const ERROR_TOAST_GAP_MS = 3 * 60_000;

// Whose version of the one item stayed, and where the other went.
function keptOne(item: SyncItem, peerName: string): string {
  const theirs = item.direction === "toLocal";
  if (item.deleted) {
    return theirs
      ? `Removed here too, as on ${peerName}. ${MACHINE.ThisMachine}'s version is in the backup.`
      : `Removed on ${peerName} too, as here. Its version is in the backup there.`;
  }
  const newer = theirs ? item.remoteMtime > item.localMtime : item.localMtime > item.remoteMtime;
  const kept = `Kept ${theirs ? peerName : MACHINE.thisMachine}'s version${newer ? ", which is newer" : ""}.`;
  return theirs
    ? `${kept} ${MACHINE.ThisMachine}'s is in the backup.`
    : `${kept} ${peerName}'s is in the backup there.`;
}

function keptSeveral(items: SyncItem[], peerName: string, noun: string): string {
  const theirs = items.filter((item) => item.direction === "toLocal").length;
  const ours = items.length - theirs;
  if (ours === 0) return `Kept all ${theirs} from ${peerName}. ${MACHINE.ThisMachine}'s are in the backup.`;
  if (theirs === 0) return `Kept all ${ours} from ${MACHINE.thisMachine}. ${peerName}'s are in the backup there.`;
  return `Kept ${theirs} from ${peerName} and ${ours} from ${MACHINE.thisMachine}. Each ${noun} has a backup of its own versions.`;
}

function errorMessage(peerName: string): string {
  return `Couldn't finish syncing with ${peerName}. It'll keep trying.`;
}

/// The toast (if any) for one auto-sync result. A run that errored surfaces the
/// error (throttled via `lastErrorAt`, the last time an error toast was shown for
/// this peer); otherwise a run that resolved a conflict surfaces that; a clean run
/// produces nothing. Pure — the caller records `now` as the new `lastErrorAt`
/// whenever this returns an `error` toast.
export function autoSyncToast(
  result: AutoSyncResult,
  peer: { name: string; words: Pick<ReturnType<typeof machineWords>, "noun" | "plural"> },
  lastErrorAt: number | undefined,
  now: number,
  gapMs: number = ERROR_TOAST_GAP_MS,
): AutoSyncToast {
  const errors = result.errors?.length ?? 0;
  const conflicts = result.conflicts ?? [];
  if (errors > 0) {
    if (lastErrorAt !== undefined && now - lastErrorAt < gapMs) return null;
    return { kind: "error", message: errorMessage(peer.name) };
  }
  if (conflicts.length > 0) {
    const [first] = conflicts;
    const what = conflicts.length === 1 ? syncItemLabel(first) : `${conflicts.length} items`;
    const lostHere = conflicts.some((item) => item.direction === "toLocal");
    return {
      kind: "conflict",
      message: `${what} changed on both ${peer.words.plural}`,
      description:
        conflicts.length === 1 ? keptOne(first, peer.name) : keptSeveral(conflicts, peer.name, peer.words.noun),
      backupPath: (lostHere && result.backupPath) || undefined,
    };
  }
  return null;
}
