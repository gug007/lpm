import type { DiskGroupRow } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { listNames } from "../ignored/syncWords";
import { ConfirmDialog } from "../ui/ConfirmDialog";

const LEAD = "font-medium text-[var(--text-primary)]";

/** Asks before anything goes: what stays, what comes back and what doesn't. */
export function DiskConfirmDialog({
  open,
  groups,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  groups: readonly DiskGroupRow[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const chosen = groups.filter((g) => g.state !== "none");
  const size = formatDisk(chosen.reduce((n, g) => n + g.chosen, 0));
  const back = chosen.filter((g) => !g.gone && !g.stops && !g.spare).map((g) => g.word);
  const spare = chosen.filter((g) => g.spare).map((g) => g.word);
  const gone = [...new Set(chosen.flatMap((g) => g.gone ?? []))];
  const stops = chosen.flatMap((g) => g.stops ?? []);
  return (
    <ConfirmDialog
      open={open}
      title={`Free up ${size}?`}
      confirmLabel={`Free ${size}`}
      widthClassName="w-[420px]"
      zIndexClassName="z-[75]"
      onCancel={onCancel}
      onConfirm={onConfirm}
      body={
        <div className="flex flex-col gap-2.5 text-pretty">
          <p>
            <span className={LEAD}>Stays:</span> your projects' code, changes, .env files, Git history and finished app builds.
          </p>
          {back.length > 0 && (
            <p>
              <span className={LEAD}>Comes back:</span> {listNames(back)}. Your next build, install or start takes longer.
            </p>
          )}
          {spare.length > 0 && (
            <p>
              <span className={LEAD}>Not needed any more:</span> {listNames(spare)}.
            </p>
          )}
          {stops.length > 0 && (
            <p>
              <span className={LEAD}>Stops working:</span> {stops.join(" Also ")}
            </p>
          )}
          {gone.length > 0 && (
            <p className="rounded-lg bg-[var(--accent-amber)]/12 px-3 py-2.5 text-[var(--accent-amber-text)]">
              <span className="font-medium">Can't be restored:</span> {gone.join(" Also ")}
            </p>
          )}
        </div>
      }
    />
  );
}
