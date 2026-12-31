import { ArrowRight } from "lucide-react";
import { MACHINE as M } from "../../machineWords";
import type { SyncItem } from "../../peer/syncItems";
import { SyncItemTime } from "./SyncItemTime";

// Which side's copy replaces the other's, and when each last changed.
export function SyncItemSides({ item, peerName }: { item: SyncItem; peerName: string }) {
  const here = { name: M.ThisMachine, ms: item.localMtime };
  const there = { name: peerName, ms: item.remoteMtime };
  const [from, to] = item.direction === "toRemote" ? [here, there] : [there, here];
  return (
    <span className="flex shrink-0 items-center gap-1 text-[11px] text-[var(--text-muted)]">
      <span className="max-w-[90px] truncate">{from.name}</span>
      <SyncItemTime ms={from.ms} />
      <ArrowRight size={11} className="shrink-0 text-[var(--text-muted)]" />
      <span className="max-w-[90px] truncate">{to.name}</span>
      <SyncItemTime ms={to.ms} />
    </span>
  );
}
