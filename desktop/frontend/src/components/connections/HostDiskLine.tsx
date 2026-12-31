import { diskSummary, isLow } from "../../diskSpace";
import { openMainView } from "../../openMainView";
import { useDisk } from "../../store/disk";
import { useHostDisk } from "./useHostDisk";

/** A connected host's free disk space under its status line, amber when low, with
 *  the way to free some. */
export function HostDiskLine({ slug, connected }: { slug: string; connected: boolean }) {
  const { disk, cleanable } = useHostDisk(slug, connected);
  if (!disk) return null;

  const freeUp = () => {
    useDisk.getState().show(slug);
    openMainView("disk");
  };

  return (
    <div className="flex min-w-0 items-center gap-2 text-[11px]">
      <p className={`truncate ${isLow(disk) ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}>
        {diskSummary(disk)}
      </p>
      {cleanable && (
        <button
          type="button"
          onClick={freeUp}
          className="shrink-0 rounded-sm font-medium text-[var(--text-primary)] underline underline-offset-2 outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]"
        >
          Free up space
        </button>
      )}
    </div>
  );
}
