import type { GoneList } from "../../diskGone";
import { formatDisk } from "../../formatDisk";

const SIZE = "shrink-0 tabular-nums";

/** Names what a cleanup deletes for good. */
export function DiskGoneBox({ gone: { rows, more } }: { gone: GoneList }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-[var(--accent-amber)]/12 px-3 py-2.5 text-[var(--accent-amber-text)]">
      <p className="font-medium">{rows.length === 1 ? "This can't be restored:" : "These can't be restored:"}</p>
      <ul className="flex flex-col gap-1.5">
        {rows.map(({ id, name, about, bytes }) => (
          <li key={id} className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1">
              <span className="block break-words font-medium">{name}</span>
              {about && <span className="block text-[12px] leading-snug opacity-85">{about}</span>}
            </span>
            <span className={SIZE}>{formatDisk(bytes)}</span>
          </li>
        ))}
        {more && (
          <li className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1">and {more.count} more</span>
            <span className={SIZE}>{formatDisk(more.bytes)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}
