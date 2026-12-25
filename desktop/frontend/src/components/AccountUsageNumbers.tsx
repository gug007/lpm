import type { AccountUsage } from "../sidebarUsage";
import { usagePercentColor } from "./usagePercentColor";

/** When an account's window resets and how much of it is used, at the end of
 *  its line as in the sidebar. The bar itself is UsageLanes. */
export function AccountUsageNumbers({ usage }: { usage: AccountUsage }) {
  return (
    <span className="flex shrink-0 items-center gap-2 tabular-nums" title={usage.summary}>
      {usage.windowShort && <span className="text-[10px] text-[var(--text-muted)]">{usage.windowShort}</span>}
      <span className="text-[10px] text-[var(--text-muted)]">{usage.detail}</span>
      <span
        className={`w-8 text-right text-[11px] ${usagePercentColor(usage)}`}
      >
        {usage.percentText}
      </span>
      <span className="sr-only">{usage.summary}</span>
    </span>
  );
}
