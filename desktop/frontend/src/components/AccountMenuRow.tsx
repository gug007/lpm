import type { AccountTool } from "../accountTools";
import { providerMeta } from "../agentStatus";
import type { AccountUsage } from "../sidebarUsage";
import { AccountLimitLine } from "./AccountLimitLine";
import { AccountUsageBar } from "./AccountUsageBar";
import { AccountUsageNumbers } from "./AccountUsageNumbers";
import { SelectedMark } from "./ui/SelectedMark";
import { SELECTED_ROW } from "./ui/selectedRow";

interface AccountMenuRowProps {
  tool: AccountTool;
  label: string;
  signedIn: boolean;
  usage: AccountUsage | null;
  // Signed out, and picking it signs it in first.
  signsIn?: boolean;
  // The one picked: the whole row is filled, so it's seen without reading.
  current: boolean;
  // What being picked means here, on the row's tag.
  currentTag?: string;
  // The account it shares a login with, by name.
  sameAsName?: string;
  // Keeps the height of a row with usage and a limit line, for readings that
  // may arrive while the menu is open.
  reserve?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** One account in an account menu: its name, then its limits drawn the
 *  way the sidebar draws them, with a line about one it has reached or is close
 *  to, so the account with room left can be picked at a glance. */
export function AccountMenuRow({
  tool,
  label,
  signedIn,
  usage,
  signsIn = false,
  current,
  currentTag,
  sameAsName,
  reserve = false,
  disabled,
  onClick,
}: AccountMenuRowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-current={current || undefined}
      className={`flex w-full flex-col gap-1 px-3 py-1.5 text-left text-[11px] outline-none transition-colors disabled:pointer-events-none ${
        current
          ? SELECTED_ROW
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-hover)] focus-visible:text-[var(--text-primary)] disabled:opacity-50"
      }`}
    >
      <span className="flex w-full items-center gap-2">
        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
          {current ? (
            <SelectedMark />
          ) : (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: signedIn ? providerMeta(tool).color : "var(--text-muted)" }}
            />
          )}
        </span>
        <span className="min-w-0 truncate">{label}</span>
        {current && currentTag && (
          <span className="shrink-0 rounded bg-[var(--accent-claude-text)] px-1 text-[10px] leading-4 text-[var(--bg-primary)]">
            {currentTag}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center">
          {signsIn ? (
            <span className="font-medium text-[var(--text-primary)]">Sign in…</span>
          ) : !signedIn ? (
            <span className="text-[10px] text-[var(--text-muted)]">Not signed in</span>
          ) : usage ? (
            <AccountUsageNumbers usage={usage} />
          ) : (
            <span className="text-[10px] text-[var(--text-muted)]">—</span>
          )}
        </span>
      </span>
      {signsIn && (
        <span className="pl-[22px] text-[10px] font-normal leading-[15px] text-[var(--text-muted)]">
          Signed out. Sign in, then use it here
        </span>
      )}
      {signedIn && sameAsName && (
        <span className="pl-[22px] text-[10px] font-normal text-[var(--accent-amber-text)]">
          Same login as {sameAsName}
        </span>
      )}
      {signedIn && (usage?.limit || reserve) && (
        <span className="block min-h-[15px] pl-[22px]">{usage?.limit && <AccountLimitLine limit={usage.limit} />}</span>
      )}
      {signedIn && (usage || reserve) && (
        <span className="block min-h-[5px] w-full">
          {usage && <AccountUsageBar usage={usage} className="pl-[22px]" />}
        </span>
      )}
    </button>
  );
}
