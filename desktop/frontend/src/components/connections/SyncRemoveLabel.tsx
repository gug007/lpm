import { Trash2 } from "lucide-react";
import { MACHINE as M } from "../../machineWords";
import type { SyncItem } from "../../peer/syncItems";
import { SyncItemTime } from "./SyncItemTime";

// An item deleted on one side, and when the copy the other still has last changed.
export function SyncRemoveLabel({ item, peerName }: { item: SyncItem; peerName: string }) {
  const { kind, direction } = item;
  const where = direction === "toRemote" ? peerName : M.ThisMachine;
  const what = kind === "skill" || kind === "kept-skill" || kind === "shared-skill" ? "skill" : "file";
  const ms = direction === "toRemote" ? item.remoteMtime : item.localMtime;
  return (
    <span className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--accent-red)]">
      <span
        className="flex min-w-0 items-center gap-1"
        title={`This ${what} was deleted and will be removed on ${where}. A backup is kept.`}
      >
        <Trash2 size={11} className="shrink-0" />
        <span className="max-w-[150px] truncate">Removed on {where}</span>
      </span>
      {ms > 0 && (
        <span className="flex shrink-0 items-center gap-1 text-[var(--text-muted)]">
          · changed <SyncItemTime ms={ms} />
        </span>
      )}
    </span>
  );
}
