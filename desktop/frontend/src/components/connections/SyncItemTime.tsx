import { fullStamp, relativeAgo } from "../../relativeTime";

// When one side last changed an item. Nothing for a side that doesn't have it.
export function SyncItemTime({ ms }: { ms: number }) {
  if (ms <= 0) return null;
  const unix = Math.floor(ms / 1000);
  return (
    <span title={fullStamp(unix)} className="shrink-0 whitespace-nowrap text-[var(--text-primary)]">
      {relativeAgo(unix)}
    </span>
  );
}
