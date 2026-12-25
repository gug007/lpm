import type { AccountUsage } from "../../../sidebarUsage";
import { AccountLimitLine } from "../../AccountLimitLine";
import { AccountUsageBar } from "../../AccountUsageBar";
import { AccountUsageNumbers } from "../../AccountUsageNumbers";
import { CheckIcon } from "../../icons";

// One choice in the Claude account menu: a check on the one in use, a note
// beside it, and the account's usage as the sidebar shows it.
export function JobAccountRow({
  label,
  detail,
  usage = null,
  active,
  onClick,
}: {
  label: string;
  detail?: string;
  usage?: AccountUsage | null;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-active={active || undefined}
      onClick={onClick}
      className={`flex w-full flex-col gap-1 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)] ${
        active
          ? "text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      }`}
    >
      <span className="flex w-full items-center gap-2">
        <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[var(--accent-cyan)] [&_svg]:h-3.5 [&_svg]:w-3.5">
          {active && <CheckIcon />}
        </span>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {detail && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{detail}</span>}
        {usage && <AccountUsageNumbers usage={usage} />}
      </span>
      {usage?.limit && <AccountLimitLine limit={usage.limit} className="pl-[22px]" />}
      {usage && <AccountUsageBar usage={usage} className="pl-[22px]" />}
    </button>
  );
}
