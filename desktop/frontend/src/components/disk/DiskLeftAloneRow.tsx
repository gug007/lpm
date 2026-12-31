import { useState, type ReactNode } from "react";
import { isAddedFolder, type LeftAlone } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { TEXT_ACTION } from "../ui/buttons";

/** One place lpm leaves alone: why, and what someone can do about it. */
export function DiskLeftAloneRow({
  place,
  held,
  waiting,
  short,
  checking,
  onWait,
  onAllow,
  onForget,
  onCheck,
  onStop,
}: {
  place: LeftAlone;
  held?: number;
  // Whether lpm cleans it once nothing uses it; undefined when it can't there.
  waiting?: boolean;
  // What waiting means is said above already.
  short: boolean;
  // It's being looked in once more.
  checking: boolean;
  onWait: (on: boolean) => void;
  onAllow: () => void;
  onForget: () => void;
  onCheck: () => void;
  onStop: () => Promise<void>;
}) {
  const [stopping, setStopping] = useState(false);
  const stop = async () => {
    setStopping(true);
    await onStop();
    setStopping(false);
  };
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
  const doing = stopping ? "Stopping…" : checking && place.unchecked ? "Checking…" : null;
  const wait = short ? "Waiting" : "Waiting. lpm cleans it once nothing has used it for 10 minutes";
  return (
    <li className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-0.5">
      <span className="min-w-[45%] flex-1 text-pretty">
        <span className="font-medium text-[var(--text-primary)]">{place.name}</span>{" "}
        <span className="text-[var(--text-muted)]">{waiting ? wait : place.why}</span>
      </span>
      {doing && (
        <span role="status" className="shrink-0 py-0.5 text-[var(--text-muted)]">
          {doing}
        </span>
      )}
      {!doing && !!place.services?.length && action("Stop services", () => void stop())}
      {waiting && action("Cancel", () => onWait(false))}
      {waiting === false && place.inUse && action("Clean this when it's free", () => onWait(true))}
      {!doing && place.unchecked && action("Check again", onCheck)}
      {place.kept && action("Allow again", onAllow)}
      {!place.inUse && isAddedFolder(place.id) && action("Stop listing", onForget)}
      {!!held && <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{formatDisk(held)}</span>}
    </li>
  );
}
