import type { ReactNode } from "react";
import type { AccountUsage } from "../sidebarUsage";
import { AccountUsageColumn } from "./AccountUsageColumn";
import { InlineNameEditor } from "./InlineNameEditor";

export interface AccountChip {
  text: string;
  tone: "claude" | "red" | "amber" | "muted" | "plain";
}

export interface AccountRename {
  // The name to start from, and what stands in when it is cleared, for an
  // account that can go without one; the shown name otherwise.
  initial?: string;
  placeholder?: string;
  onCommit: (label: string) => void;
  onCancel: () => void;
}

const TONES: Record<AccountChip["tone"], string> = {
  claude: "bg-[color-mix(in_srgb,var(--accent-claude)_16%,transparent)] text-[var(--accent-claude-text)]",
  red: "bg-[color-mix(in_srgb,var(--accent-red)_14%,transparent)] text-[var(--accent-red-text)]",
  amber: "bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] text-[var(--accent-amber-text)]",
  muted: "bg-[var(--bg-active)] text-[var(--text-muted)]",
  plain: "bg-[var(--bg-active)] text-[var(--text-secondary)]",
};

// Without room for one line, the usage goes on its own under the name.
const NARROW_ROW = "@max-[36rem]/account:flex-wrap";
const NARROW_USAGE =
  "@max-[36rem]/account:order-last @max-[36rem]/account:w-full @max-[36rem]/account:flex-row-reverse @max-[36rem]/account:items-center @max-[36rem]/account:gap-2.5";
const UNDER_NAME = "@max-[36rem]/account:pl-[42px]";
const UNDER_INDENTED_NAME = "@max-[36rem]/account:pl-[92px]";

interface AccountListRowProps {
  label: string;
  signedIn: boolean;
  planLabel?: string;
  // Under the name: the email, or why the account can't take turns yet.
  detail: ReactNode;
  usage?: AccountUsage | null;
  chips: AccountChip[];
  // Its place in the rotation, beside the drag handle.
  order?: number;
  handle?: ReactNode;
  // Leaves room for the handle and place so names line up with rotation rows.
  indent?: boolean;
  rename?: AccountRename;
  actions?: ReactNode;
  menu?: ReactNode;
}

/** One account in Settings → Accounts & usage: who it is, where it stands for
 *  new sessions, its usage, and what can be done with it. */
export function AccountListRow({
  label,
  signedIn,
  planLabel,
  detail,
  usage,
  chips,
  order,
  handle,
  indent = false,
  rename,
  actions,
  menu,
}: AccountListRowProps) {
  return (
    <div className="@container/account">
      <div className={`flex items-center gap-2.5 px-4 py-2.5 text-sm ${NARROW_ROW}`}>
        {handle}
        {order !== undefined && (
          <span className="w-3.5 shrink-0 text-center text-[11px] tabular-nums text-[var(--text-muted)]">{order}</span>
        )}
        {indent && <span className="w-10 shrink-0" />}
        <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-active)] text-[12px] font-semibold uppercase text-[var(--text-secondary)]">
          {label.charAt(0)}
          <span
            className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-secondary)] ${
              signedIn ? "bg-[var(--accent-green)]" : "bg-[var(--text-muted)]"
            }`}
            title={signedIn ? "Signed in" : "Not signed in"}
          />
        </span>
        <span className="min-w-0 flex-1">
          {rename ? (
            <span className="flex items-center gap-2">
              <InlineNameEditor
                initial={rename.initial ?? label}
                placeholder={rename.placeholder}
                clearable={rename.initial !== undefined}
                commitTitle="Save (Esc to cancel)"
                onCommit={rename.onCommit}
                onCancel={rename.onCancel}
              />
            </span>
          ) : (
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">{label}</span>
              {planLabel && (
                <span className="shrink-0 rounded border border-[var(--border)] px-1 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {planLabel}
                </span>
              )}
              {chips.map((chip) => (
                <span key={chip.text} className={`shrink-0 rounded-full px-2 py-px text-[10px] ${TONES[chip.tone]}`}>
                  {chip.text}
                </span>
              ))}
            </span>
          )}
          <span className="block text-[11px] leading-snug wrap-anywhere text-[var(--text-muted)]">{detail}</span>
        </span>
        {usage && (
          <AccountUsageColumn
            usage={usage}
            className={`w-36 ${NARROW_USAGE} ${indent || handle ? UNDER_INDENTED_NAME : UNDER_NAME}`}
          />
        )}
        {actions && <span className="flex shrink-0 items-center gap-1.5">{actions}</span>}
        {menu ?? <span className="w-7 shrink-0" />}
      </div>
    </div>
  );
}
