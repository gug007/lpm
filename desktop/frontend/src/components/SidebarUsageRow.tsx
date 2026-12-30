import type { UsageRow } from "../sidebarUsage";
import type { AccountMark, AccountNote } from "../sidebarUsageNote";
import { UsageCountdown } from "./UsageCountdown";
import { UsageLanes } from "./UsageLanes";
import { usagePercentColor } from "./usagePercentColor";

const TAG_FILLED =
  "font-medium bg-[color-mix(in_srgb,var(--accent-claude)_16%,transparent)] text-[var(--accent-claude-text)]";
const TAG_QUIET = "bg-[var(--bg-active)] text-[var(--text-muted)]";

const TAG: Record<AccountMark, { text: string; className: string }> = {
  tab: { text: "this tab", className: TAG_FILLED },
  current: { text: "in use", className: TAG_FILLED },
  next: {
    text: "new tabs",
    className:
      "text-[var(--accent-claude-text)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--accent-claude)_45%,transparent)]",
  },
  standby: {
    text: "pool",
    className:
      "text-[var(--text-muted)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--text-primary)_20%,transparent)]",
  },
};

// What the Sign in button over a signed-out row reads, whose room the row keeps.
export const SIGN_IN = "Sign in";
export const SIGN_IN_TEXT = "text-[11px] font-medium leading-[16.5px]";

/** One usage row of the sidebar: whose usage it is, how much of the window is
 *  gone and when it comes back, over its bar. */
export function SidebarUsageRow({ row, note, signsIn }: { row: UsageRow; note?: AccountNote; signsIn: boolean }) {
  const width = row.fraction > 0 ? Math.max(2, Math.round(row.fraction * 100)) : 0;
  const { signedOut } = row;
  return (
    <>
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            backgroundColor: signedOut ? "var(--text-muted)" : row.color,
            opacity: row.stale && !signedOut ? 0.5 : 1,
          }}
        />
        <span
          className={`min-w-[42px] max-w-[96px] truncate text-[11px] text-[var(--text-secondary)] ${signedOut ? "" : "shrink-0"}`}
        >
          {row.label}
        </span>
        {note && (
          <>
            <span
              aria-hidden="true"
              className={`shrink-0 rounded px-1 text-[10px] leading-4 ${signedOut ? TAG_QUIET : TAG[note.mark].className}`}
            >
              {TAG[note.mark].text}
            </span>
            <span className="sr-only">{note.text}</span>
          </>
        )}
        {signedOut ? (
          <>
            <span className="ml-auto shrink-0 text-[10px] text-[var(--accent-amber-text)]">Signed out</span>
            {signsIn && (
              <span aria-hidden="true" className={`invisible shrink-0 ${SIGN_IN_TEXT}`}>
                {SIGN_IN}
              </span>
            )}
          </>
        ) : (row.reached || row.runsOut) && row.detail ? (
          <UsageCountdown window={row.windowShort} time={row.detail} until={row.reached ? "back" : "out"} />
        ) : (
          <>
            {row.windowShort && (
              <span className="ml-auto shrink-0 text-[10px] text-[var(--text-muted)]">{row.windowShort}</span>
            )}
            <span
              className={`${row.windowShort ? "" : "ml-auto "}min-w-0 truncate text-[10px] tabular-nums text-[var(--text-muted)]`}
            >
              {row.detail}
            </span>
          </>
        )}
        {row.percentText && !signedOut && (
          <span className={`w-8 shrink-0 text-right text-[11px] tabular-nums ${usagePercentColor(row)}`}>
            {row.percentText}
          </span>
        )}
        {row.laneText && !signedOut && <span className="sr-only">{row.laneText}</span>}
      </span>
      {row.lane || row.percent !== null ? (
        <UsageLanes upper={row} pace={row.pace} lower={row.lane} dim={row.stale || signedOut} />
      ) : (
        <span className="block h-[3px] w-full overflow-hidden rounded-full bg-[var(--bg-active)]">
          <span
            className="block h-full rounded-full transition-[width] duration-500"
            style={{ width: `${width}%`, backgroundColor: row.fill, opacity: row.stale ? 0.4 : 1 }}
          />
        </span>
      )}
    </>
  );
}
