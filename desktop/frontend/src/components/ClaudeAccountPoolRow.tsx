import { isOrgAccount } from "../claudeOrgAccount";
import type { AccountUsage } from "../sidebarUsage";
import type { PoolAccount } from "../store/claudePool";
import { AccountUsageColumn } from "./AccountUsageColumn";
import { ChevronDownIcon, ChevronUpIcon } from "./icons";
import { BTN_SECONDARY_SM } from "./ui/buttons";

const ARROW =
  "flex h-4 w-5 items-center justify-center rounded text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-30";

function detailOf(account?: PoolAccount): string {
  if (!account?.signedIn) return "Not signed in";
  if (!isOrgAccount(account)) return account.email;
  return [account.email, "Can be billed to its organization"].filter(Boolean).join(" · ");
}

interface ClaudeAccountPoolRowProps {
  label: string;
  account?: PoolAccount;
  // An organization's account that may not take turns before it's allowed.
  needsAllowing: boolean;
  // Its place in the list, from 0; null while it isn't ticked.
  place: number | null;
  last: boolean;
  // Why nothing more can be ticked, while the list is full.
  full?: string;
  // The project's new sessions use it now.
  current: boolean;
  usage: AccountUsage | null;
  onToggle: (on: boolean) => void;
  onMove: (delta: -1 | 1) => void;
  onAllow: () => void;
  // Unset where this machine can't sign it in.
  onSignIn?: () => void;
}

/** One account in "Choose accounts…": its tick and place in the list, or what
 *  it needs before it can be ticked. Its usage shows either way, to pick by. */
export function ClaudeAccountPoolRow({
  label,
  account,
  needsAllowing,
  place,
  last,
  full,
  current,
  usage,
  onToggle,
  onMove,
  onAllow,
  onSignIn,
}: ClaudeAccountPoolRowProps) {
  const on = place !== null;
  const signedIn = !!account?.signedIn;
  const noRoom = on ? undefined : full;
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-[12.5px]">
      <span className="flex" title={signedIn && !needsAllowing ? noRoom : undefined}>
        <input
          type="checkbox"
          aria-label={`Use ${label}`}
          checked={on}
          disabled={!on && (!signedIn || needsAllowing || !!noRoom)}
          onChange={(e) => onToggle(e.target.checked)}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[var(--text-primary)]">{label}</span>
          {account?.planLabel && (
            <span className="shrink-0 rounded border border-[var(--border)] px-1 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {account.planLabel}
            </span>
          )}
          {on && current && (
            <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--accent-claude)_16%,transparent)] px-1.5 text-[10px] text-[var(--accent-claude-text)]">
              New sessions
            </span>
          )}
        </span>
        <span className="block text-[11px] wrap-anywhere text-[var(--text-muted)]">{detailOf(account)}</span>
      </span>
      {signedIn && !needsAllowing && usage && <AccountUsageColumn usage={usage} className="w-28" />}
      {signedIn && needsAllowing && (
        <span className="flex shrink-0" title={noRoom}>
          <button
            type="button"
            className={BTN_SECONDARY_SM}
            aria-label={`Allow ${label}`}
            disabled={!!noRoom}
            onClick={onAllow}
          >
            Allow…
          </button>
        </span>
      )}
      {!signedIn && onSignIn && (
        <button
          type="button"
          className={`${BTN_SECONDARY_SM} shrink-0`}
          aria-label={`Sign in to ${label}`}
          onClick={onSignIn}
        >
          Sign in…
        </button>
      )}
      {on ? (
        <span className="flex shrink-0 flex-col">
          <button type="button" className={ARROW} disabled={place === 0} onClick={() => onMove(-1)} aria-label="Move up">
            <ChevronUpIcon />
          </button>
          <button type="button" className={ARROW} disabled={last} onClick={() => onMove(1)} aria-label="Move down">
            <ChevronDownIcon />
          </button>
        </span>
      ) : (
        signedIn && !needsAllowing && <span className="w-5 shrink-0" />
      )}
    </div>
  );
}
