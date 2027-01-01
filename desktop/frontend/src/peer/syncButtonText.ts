import { plural } from "../projectArchive";
import type { SyncItem } from "./syncItems";

/** The sync button, with what it removes counted apart. */
export function syncButtonText(items: SyncItem[]): string {
  const removed = items.filter((item) => item.deleted).length;
  const copied = items.length - removed;
  if (removed === 0) return `Sync ${plural(copied, "item")}`;
  return copied === 0 ? `Remove ${removed}` : `Sync ${copied}, remove ${removed}`;
}
