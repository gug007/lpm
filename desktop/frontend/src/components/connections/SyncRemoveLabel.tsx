import { Trash2 } from "lucide-react";
import { MACHINE as M } from "../../machineWords";
import type { SyncItem } from "../../peer/syncItems";
import { fullStamp, relativeAgo } from "../../relativeTime";

// An item deleted on one side, which the sync removes from the other too.
export function SyncRemoveLabel({ item, peerName }: { item: SyncItem; peerName: string }) {
  const { kind, direction } = item;
  const fromPeer = direction === "toRemote";
  const [from, deletedOn] = fromPeer ? [peerName, M.thisMachine] : [M.thisMachine, peerName];
  const what = kind === "skill" || kind === "kept-skill" || kind === "shared-skill" ? "skill" : "file";
  const changed = Math.floor((fromPeer ? item.remoteMtime : item.localMtime) / 1000);
  const age = changed > 0 ? `, where it last changed ${relativeAgo(changed)} (${fullStamp(changed)})` : "";
  return (
    <span
      className="flex min-w-0 items-center gap-1 text-[11px]"
      title={`This ${what} was deleted on ${deletedOn}, so syncing removes it from ${from} too${age}. A backup is kept.`}
    >
      <Trash2 size={11} className="shrink-0 text-[var(--accent-red-text)]" />
      <span className="max-w-[240px] truncate text-[var(--accent-red-text)]">Will be removed from {from}</span>
      <span className="max-w-[180px] truncate text-[var(--text-muted)]">· deleted on {deletedOn}</span>
    </span>
  );
}
