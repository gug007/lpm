import { CircleAlert } from "lucide-react";
import { ACCOUNT_TOOLS, type AccountTool } from "../accountTools";
import { joinWords } from "../jobsScheduleRules";

/** Said above the accounts when several of them ended up on one login, which
 *  happens when the browser was still on another account during sign-in. */
export function SameLoginNotice({ tool, names }: { tool: AccountTool; names: string[] }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 bg-[color-mix(in_srgb,var(--accent-amber)_10%,transparent)] px-4 py-3"
    >
      <CircleAlert size={15} className="mt-0.5 shrink-0 text-[var(--accent-amber-text)]" />
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-[var(--text-primary)]">
          {joinWords(names)} are signed in to the same {ACCOUNT_TOOLS[tool].login}
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          They share one set of limits, so switching between them gives you no extra room. Sign in again to any that
          should be a different account.
        </p>
      </div>
    </div>
  );
}
