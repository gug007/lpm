import { RefreshCw } from "lucide-react";
import type { PrBranchUpdate } from "../hooks/usePrBranchUpdate";
import { BTN_ON_NOTE } from "./ui/buttons";

/** The note on a branch that is behind its base, with the button that brings the
 *  base's new commits in, or what stopped that. */
export function PrUpdateNote({
  behind,
  update,
  className = "",
}: {
  /** What to say while it's behind; undefined once it isn't. */
  behind?: string;
  update: PrBranchUpdate;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-md bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] py-1.5 pl-2 pr-1.5 text-[11px] leading-snug text-[var(--text-secondary)] ${className}`}
    >
      <p role={update.error ? "alert" : undefined} className="min-w-0 flex-1 break-words">
        {update.error ?? behind}
      </p>
      {behind && (
        <button type="button" onClick={update.run} disabled={update.busy} className={BTN_ON_NOTE}>
          <RefreshCw size={11} aria-hidden className={update.busy ? "animate-spin" : ""} />
          {update.busy ? "Updating…" : "Update branch"}
        </button>
      )}
    </div>
  );
}
