import { useId } from "react";
import { ChevronRight } from "lucide-react";
import { formatDisk } from "../../formatDisk";
import { DOCKER, sizeText, useDiskOthers, type Other } from "../../store/diskOthers";
import { DiskOtherPart } from "./DiskOtherPart";

const NAME = "min-w-0 truncate font-medium text-[var(--text-primary)]";

/** One line of what takes the rest of the disk, which unfolds into what it's made of
 *  where that can be told apart. */
export function DiskOtherLine({ other }: { other: Other }) {
  const { parts, unfolded, unfold } = useDiskOthers();
  const listId = useId();
  const { id, name } = other;
  const own = parts[id];
  const isDocker = id === DOCKER;
  const isOpen = unfolded.includes(id);
  const size = <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{sizeText(other)}</span>;

  if (!other.parts || isDocker) {
    // "images 24.1 GB, volumes 12.6 GB"
    const made = isDocker && own?.map((part) => `${part.name} ${formatDisk(part.bytes ?? 0)}`).join(", ");
    return (
      <li className="flex items-baseline gap-3 pl-5">
        <span className="min-w-0 flex-1 truncate" title={made ? `${name} ${made}` : undefined}>
          <span className={NAME}>{name}</span>
          {made && <span className="text-[var(--text-muted)]"> {made}</span>}
        </span>
        {size}
      </li>
    );
  }

  const rows = [...(own ?? [])].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));
  return (
    <li>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => unfold(id, !isOpen)}
        className="flex w-full items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <ChevronRight
            size={14}
            className={`shrink-0 text-[var(--text-muted)] transition-transform motion-reduce:transition-none ${isOpen ? "rotate-90" : ""}`}
          />
          <span className={NAME}>{name}</span>
        </span>
        {size}
      </button>
      {isOpen && (
        <ul id={listId} aria-label={name} className="flex flex-col pt-1">
          {own === undefined && <li className="pl-9 text-[var(--text-muted)]">Looking…</li>}
          {own === null && <li className="pl-9 text-[var(--text-muted)]">Couldn't look at what's in it.</li>}
          {rows.map((part) => (
            <DiskOtherPart key={part.id} part={part} />
          ))}
        </ul>
      )}
    </li>
  );
}
