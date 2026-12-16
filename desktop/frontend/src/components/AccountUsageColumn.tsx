import type { AccountUsage } from "../sidebarUsage";
import { AccountUsageBar } from "./AccountUsageBar";
import { AccountUsageNumbers } from "./AccountUsageNumbers";

/** An account's usage in a column of its own, beside its name and email. */
export function AccountUsageColumn({ usage, className = "" }: { usage: AccountUsage; className?: string }) {
  return (
    <span className={`flex shrink-0 flex-col items-end gap-1 ${className}`}>
      <AccountUsageNumbers usage={usage} />
      <AccountUsageBar usage={usage} />
    </span>
  );
}
