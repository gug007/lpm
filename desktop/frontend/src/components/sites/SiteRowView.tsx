import { MoreHorizontal } from "lucide-react";
import {
  belongsLabel,
  lastUsed,
  siteRule,
  siteStatus,
  type SiteRow,
} from "../../sites";
import { BTN_PRIMARY_TONE, BTN_SECONDARY_SM, ICON_ACTION } from "../ui/buttons";
import { StatusChip } from "../ui/StatusChip";

// One set of columns for the header and every row, sized to the widest
// actions cell, so the columns line up whatever buttons a row shows. Inside a
// narrow @container, when an agent may use the login and when one last did sit
// under the login and the status instead of in columns of their own.
export const SITES_TABLE =
  "grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] gap-x-3 @min-[820px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1.15fr)_minmax(0,1.15fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto]";
export const SITES_ROW = "col-span-full grid grid-cols-subgrid items-center";
export const SITES_WIDE_ONLY = "hidden @min-[820px]:block";
const NARROW_ONLY = "@min-[820px]:hidden";

// Primary, at the small size of the row's other buttons.
const BTN_PRIMARY_SM = `rounded-md border border-transparent ${BTN_PRIMARY_TONE} px-2.5 py-1 text-xs font-medium disabled:opacity-40`;

export type SiteRowState = "idle" | "busy" | "waiting";

// One site on the list: whose login it is, whether agents are signed in, when
// lpm may use it, and who used it last.
export function SiteRowView({
  row,
  project,
  nameOf,
  state,
  myChrome,
  onServer = false,
  openLabel,
  onOpen,
  onSignIn,
  onSignOut,
  onDone,
  onMenu,
}: {
  row: SiteRow;
  project: string;
  /** A project as the sidebar names it. */
  nameOf: (project: string) => string;
  state: SiteRowState;
  myChrome: boolean;
  /** A paired server's project: nobody can sign in on it by hand. */
  onServer?: boolean;
  openLabel: string;
  /** Missing where there's no screen to open the site on. */
  onOpen?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onDone: (done: boolean) => void;
  onMenu: (anchor: HTMLElement) => void;
}) {
  const out = row.status === "out" && !row.never;
  const busy = state === "busy";
  const belongs = belongsLabel(row, project, nameOf);
  const rule = siteRule(row);
  const used = lastUsed(row);
  return (
    <div
      role="row"
      className={`${SITES_ROW} border-t border-[var(--border)] px-3 py-2.5 text-[12.5px] ${
        out ? "bg-[var(--accent-amber)]/6" : ""
      }`}
    >
      <div role="cell" className="flex min-w-0 flex-col">
        {onOpen ? (
          <button
            type="button"
            title={`${openLabel}: ${row.site}`}
            aria-label={`${row.site}, ${openLabel}`}
            className="max-w-full self-start truncate text-left font-medium text-[var(--text-primary)] underline-offset-2 hover:underline"
            onClick={onOpen}
          >
            {row.site}
          </button>
        ) : (
          <span
            title={row.site}
            className="truncate font-medium text-[var(--text-primary)]"
          >
            {row.site}
          </span>
        )}
        <span
          title={row.username || undefined}
          className="truncate text-[11.5px] text-[var(--text-muted)]"
        >
          {row.username || "—"}
        </span>
      </div>
      <div role="cell" className="flex min-w-0 flex-col items-start gap-0.5">
        {row.belongs === "none" ? (
          <span className="max-w-full truncate text-[var(--text-muted)]">
            {belongs}
          </span>
        ) : (
          <StatusChip
            tone={row.belongs === "own" ? "accent" : "neutral"}
            className="max-w-full overflow-hidden"
          >
            <span title={belongs} className="min-w-0 truncate">
              {belongs}
            </span>
          </StatusChip>
        )}
        <span
          className={`${NARROW_ONLY} max-w-full truncate text-[11.5px] text-[var(--text-muted)]`}
        >
          {rule}
        </span>
      </div>
      <div role="cell" className="flex min-w-0 flex-col items-start gap-0.5">
        <StatusChip
          tone={row.never ? "neutral" : row.status === "in" ? "success" : out ? "attention" : "neutral"}
          dot={!row.never && row.status !== ""}
          className="max-w-full overflow-hidden"
        >
          <span className="min-w-0 truncate">{siteStatus(row)}</span>
        </StatusChip>
        <span
          className={`${NARROW_ONLY} max-w-full truncate text-[11.5px] text-[var(--text-muted)]`}
        >
          {row.lastUsed ? used : "Not used yet"}
        </span>
      </div>
      <div
        role="cell"
        className={`${SITES_WIDE_ONLY} truncate text-[var(--text-secondary)]`}
      >
        {rule}
      </div>
      <div
        role="cell"
        className={`${SITES_WIDE_ONLY} truncate text-[var(--text-muted)]`}
      >
        {used}
      </div>
      <div role="cell" className="flex items-center justify-end gap-1">
        {state === "waiting" ? (
          <>
            <button
              type="button"
              className={BTN_PRIMARY_SM}
              onClick={() => onDone(true)}
            >
              Done
            </button>
            <button
              type="button"
              className={BTN_SECONDARY_SM}
              onClick={() => onDone(false)}
            >
              Cancel
            </button>
          </>
        ) : row.status === "in" && !myChrome ? (
          <button
            type="button"
            className={BTN_SECONDARY_SM}
            disabled={busy}
            onClick={onSignOut}
          >
            Sign out
          </button>
        ) : onServer ? null : (
          <button
            type="button"
            className={out ? BTN_PRIMARY_SM : BTN_SECONDARY_SM}
            disabled={busy}
            onClick={onSignIn}
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
        )}
        <button
          type="button"
          aria-label={`More for ${row.site}`}
          className={ICON_ACTION}
          disabled={busy}
          onClick={(e) => onMenu(e.currentTarget)}
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
    </div>
  );
}
