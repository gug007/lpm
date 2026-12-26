import { formatDisk } from "../../formatDisk";

export interface DiskBarPart {
  name: string;
  bytes: number;
  color: string;
}

/** The disk as one bar, with what each part of it is. */
export function DiskBar({ parts }: { parts: DiskBarPart[] }) {
  const all = parts.reduce((n, part) => n + part.bytes, 0);
  return (
    <div className="flex flex-col gap-3">
      <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-[var(--bg-active)]">
        {parts.map((part) => (
          <span
            key={part.name}
            className={`transition-[width] duration-300 motion-reduce:transition-none ${part.color}`}
            style={{ width: `${all > 0 ? (part.bytes / all) * 100 : 0}%` }}
          />
        ))}
      </div>
      <ul className="flex min-h-5 flex-wrap gap-x-5 gap-y-2 text-[12px] text-[var(--text-secondary)]">
        {parts.map((part) => (
          <li key={part.name} className="flex items-center gap-1.5">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-[3px] ${part.color}`} />
            {part.name} <span className="tabular-nums text-[var(--text-primary)]">{formatDisk(part.bytes)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
