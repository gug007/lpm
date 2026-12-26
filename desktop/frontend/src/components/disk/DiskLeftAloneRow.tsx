import type { ReactNode } from "react";
import { isAddedFolder, type LeftAlone } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { TEXT_ACTION } from "../ui/buttons";

/** One place lpm leaves alone: why, and what someone can do about it. */
export function DiskLeftAloneRow({
  place,
  held,
  waiting,
  onWait,
  onAllow,
  onForget,
}: {
  place: LeftAlone;
  held?: number;
  // Whether lpm cleans it once nothing uses it; undefined when it can't there.
  waiting?: boolean;
  onWait: (on: boolean) => void;
  onAllow: () => void;
  onForget: () => void;
}) {
  const action = (label: string, onClick: () => void): ReactNode => (
    <button
      type="button"
      aria-label={`${label}: ${place.name}`}
      className={`${TEXT_ACTION} -mr-1.5 shrink-0`}
      onClick={onClick}
    >
      {label}
    </button>
  );
  return (
    <li className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-0.5">
      <span className="min-w-[45%] flex-1 text-pretty">
        <span className="font-medium text-[var(--text-primary)]">{place.name}</span>{" "}
        <span className="text-[var(--text-muted)]">
          {waiting ? "Waiting. lpm cleans it once nothing has used it for 10 minutes" : place.why}
        </span>
      </span>
      {waiting && action("Cancel", () => onWait(false))}
      {waiting === false && place.inUse && action("Clean this when it's free", () => onWait(true))}
      {place.kept && action("Allow again", onAllow)}
      {!place.inUse && isAddedFolder(place.id) && action("Stop listing", onForget)}
      {!!held && <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{formatDisk(held)}</span>}
    </li>
  );
}
