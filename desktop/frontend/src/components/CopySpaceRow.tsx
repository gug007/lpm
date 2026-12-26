import type { CopyUse } from "../copySpaceChoice";
import { folderKinds, freeableBytes, type CopySpaceInfo } from "../diskSpace";
import { formatDisk } from "../formatDisk";

// More kinds than this are counted, so the line stays short.
const KINDS_NAMED = 3;

function kindsText(space: CopySpaceInfo): string {
  const kinds = folderKinds([space]);
  const shown = kinds.slice(0, KINDS_NAMED).join(", ");
  return kinds.length > KINDS_NAMED ? `${shown} +${kinds.length - KINDS_NAMED}` : shown;
}

const STATES: Record<CopyUse, { text: string; color: string }> = {
  running: { text: "Running", color: "text-[var(--accent-green-text)]" },
  agent: { text: "Agent at work", color: "text-[var(--accent-amber-text)]" },
  inUse: { text: "In use", color: "text-[var(--accent-amber-text)]" },
  kept: { text: "Never cleaned", color: "text-[var(--text-muted)]" },
};

/** One copy in the Free space panel: whether to free it, and its own disk use,
 *  with the part that can go drawn inside it. */
export function CopySpaceRow({
  label,
  worktree,
  space,
  state,
  scale,
  ticked,
  disabled,
  onTick,
}: {
  label: string;
  worktree: boolean;
  // Absent while measuring, null when it can't be measured.
  space: CopySpaceInfo | null | undefined;
  // Why it's left alone, if it is.
  state: CopyUse | null;
  // The biggest copy's bytes, so the bars compare.
  scale: number;
  ticked: boolean;
  disabled: boolean;
  onTick: (on: boolean) => void;
}) {
  const freeable = freeableBytes(space);
  const canTick = state === null && (space === undefined || freeable > 0);
  const on = canTick && ticked;
  const width = (bytes: number) => `${scale > 0 ? Math.max(1, (bytes / scale) * 100) : 0}%`;
  return (
    <li>
      <label
        className={`flex items-start gap-2.5 px-4 py-3 ${
          canTick && !disabled ? "cursor-pointer transition-colors hover:bg-[var(--bg-hover)]" : ""
        }`}
      >
        <input
          type="checkbox"
          checked={on}
          disabled={!canTick || disabled}
          onChange={(e) => onTick(e.target.checked)}
          className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-[var(--accent-blue)]"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 items-baseline gap-2 text-[13px]">
            <span className={`truncate font-medium ${on ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>
              {label}
            </span>
            {worktree && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">worktree</span>}
            {state && <span className={`shrink-0 text-[11px] ${STATES[state].color}`}>{STATES[state].text}</span>}
            <span className="ml-auto shrink-0 tabular-nums text-[var(--text-secondary)]">
              {space === undefined ? "Measuring…" : space === null ? "—" : formatDisk(space.bytes)}
            </span>
          </div>
          {space && (
            <>
              <div className={`h-1.5 overflow-hidden rounded-full bg-[var(--bg-active)] ${on ? "" : "opacity-60"}`}>
                <div className="flex h-full" style={{ width: width(space.bytes) }}>
                  <span className="h-full bg-[var(--text-muted)] opacity-40" style={{ flex: Math.max(space.bytes - freeable, 0) }} />
                  <span className="h-full bg-[var(--text-secondary)]" style={{ flex: freeable }} />
                </div>
              </div>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                {freeable > 0 ? `${formatDisk(freeable)} can go · ${kindsText(space)}` : "Nothing to free"}
              </p>
              {state === "inUse" && (
                <p className="text-[11.5px] text-[var(--text-muted)]">{space.inUse}</p>
              )}
            </>
          )}
        </div>
      </label>
    </li>
  );
}
