import { syncItemLabel, type SyncItem } from "../../peer/syncItems";
import { CheckboxInput } from "../settings/CheckboxInput";
import { SyncConflictBadge } from "./SyncConflictBadge";
import { SyncItemSides } from "./SyncItemSides";
import { SyncRemoveLabel } from "./SyncRemoveLabel";

interface SyncItemRowProps {
  item: SyncItem;
  peerName: string;
  ticked: boolean;
  // Absent when every item has to sync.
  onTick?: (on: boolean) => void;
}

export function SyncItemRow({ item, peerName, ticked, onTick }: SyncItemRowProps) {
  const label = syncItemLabel(item);
  const Row = onTick ? "label" : "div";
  return (
    <Row className={`flex items-center justify-between gap-3 px-3 py-2 ${onTick ? "cursor-pointer" : ""}`}>
      <span className="flex min-w-0 items-center gap-2">
        {onTick && <CheckboxInput checked={ticked} onChange={onTick} aria-label={`Sync ${label}`} />}
        <span
          title={label}
          className={`min-w-0 truncate text-[13px] ${ticked ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}
        >
          {label}
        </span>
        {item.conflict && <SyncConflictBadge />}
      </span>
      {!ticked ? (
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">Left out</span>
      ) : item.deleted ? (
        <SyncRemoveLabel item={item} peerName={peerName} />
      ) : (
        <SyncItemSides item={item} peerName={peerName} />
      )}
    </Row>
  );
}
