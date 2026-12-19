import { CircleCheck } from "lucide-react";
import { BTN_PRIMARY, BTN_SECONDARY } from "../ui/buttons";

// Once GitHub is signed in with a fix waiting on it. The agent last heard it
// couldn't open the pull request, so one click tells it it can now. `as` names
// the account, as " as @login", when GitHub said.
export function SupportSignedIn({
  as,
  agent,
  onAsk,
  onDismiss,
}: {
  as: string;
  agent: string;
  onAsk: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--accent-green)]/40 bg-[var(--accent-green)]/[0.06] px-4 py-3">
      <div className="flex items-start gap-2.5">
        <CircleCheck size={15} className="mt-0.5 shrink-0 text-[var(--accent-green-text)]" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="break-words text-[13.5px] font-medium text-[var(--text-primary)]">
            Signed in to GitHub{as}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {agent} doesn't know yet. It can open the pull request now.
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onAsk} className={BTN_PRIMARY}>
          Ask {agent} to open it
        </button>
        <button type="button" onClick={onDismiss} className={BTN_SECONDARY}>
          Not now
        </button>
      </div>
    </div>
  );
}
