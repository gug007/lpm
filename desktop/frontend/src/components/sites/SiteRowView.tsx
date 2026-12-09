import { MoreHorizontal } from "lucide-react";
import {
  belongsLabel,
  lastUsed,
  RULE_LABELS,
  siteStatus,
  type SiteRow,
} from "../../sites";
import { BTN_PRIMARY, BTN_SECONDARY_SM, ICON_ACTION } from "../ui/buttons";
import { StatusChip } from "../ui/StatusChip";
import { peerRawName } from "../../peer/markers";

export const SITES_GRID =
  "grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] items-center gap-x-4";

export type SiteRowState = "idle" | "busy" | "waiting";

// One site on the list: whose login it is, whether agents are signed in, when
// lpm may use it, and who used it last.
export function SiteRowView({
  row,
  project,
  state,
  myChrome,
  onServer = false,
  onSignIn,
  onSignOut,
  onDone,
  onMenu,
}: {
  row: SiteRow;
  project: string;
  state: SiteRowState;
  myChrome: boolean;
  /** A paired server's project: nobody can sign in on it by hand. */
  onServer?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onDone: (done: boolean) => void;
  onMenu: (anchor: HTMLElement) => void;
}) {
  const out = row.status === "out";
  const busy = state === "busy";
  return (
    <div
      role="row"
      className={`${SITES_GRID} border-t border-[var(--border)] px-3 py-2.5 text-[12.5px] ${
        out ? "bg-[var(--accent-amber)]/6" : ""
      }`}
    >
      <div role="cell" className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-[var(--text-primary)]">
          {row.site}
        </span>
        <span className="truncate text-[11.5px] text-[var(--text-muted)]">
          {row.username || "—"}
        </span>
      </div>
      <div role="cell" className="min-w-0">
        {row.belongs === "none" ? (
          <span className="text-[var(--text-muted)]">
            {belongsLabel(row, peerRawName(project))}
          </span>
        ) : (
          <StatusChip
            tone={row.belongs === "own" ? "accent" : "neutral"}
            className="max-w-full overflow-hidden"
          >
            <span className="min-w-0 truncate">
              {belongsLabel(row, peerRawName(project))}
            </span>
          </StatusChip>
        )}
      </div>
      <div role="cell" className="min-w-0">
        <StatusChip
          tone={row.status === "in" ? "success" : out ? "attention" : "neutral"}
          dot={row.status !== ""}
          className="max-w-full overflow-hidden"
        >
          <span className="min-w-0 truncate">{siteStatus(row)}</span>
        </StatusChip>
      </div>
      <div role="cell" className="truncate text-[var(--text-secondary)]">
        {row.rule ? RULE_LABELS[row.rule] : "You sign in"}
      </div>
      <div role="cell" className="truncate text-[var(--text-muted)]">
        {lastUsed(row)}
      </div>
      <div role="cell" className="flex items-center justify-end gap-1">
        {state === "waiting" ? (
          <>
            <button
              type="button"
              className={BTN_PRIMARY}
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
            className={out ? BTN_PRIMARY : BTN_SECONDARY_SM}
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
