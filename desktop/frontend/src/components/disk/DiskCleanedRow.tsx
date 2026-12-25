import { formatDisk } from "../../diskItems";

/** What an automatic cleanup took, or would take. */
export function DiskCleanedRow({ name, kind, bytes }: { name: string; kind: string; bytes: number }) {
  return (
    <li className="flex items-baseline gap-3">
      <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{name}</span>
      <span className="min-w-0 flex-1 truncate text-[var(--text-muted)]">{kind}</span>
      <span className="w-16 shrink-0 text-right tabular-nums text-[var(--text-secondary)]">{formatDisk(bytes)}</span>
    </li>
  );
}
