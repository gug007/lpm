import { AlertCircle } from "lucide-react";
import { pushErrorReason } from "../gitPushErrors";

/** Auto Create PR stopped at its push with the commit already made. */
export function AutoPRPushError({ error }: { error: string }) {
  const text = error.trim();
  const reason = pushErrorReason(text);
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/5 px-3 py-2 text-[12px] leading-snug"
    >
      <AlertCircle size={15} className="mt-0.5 shrink-0 text-[var(--accent-red)]" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-[var(--text-primary)]">Committed, but not pushed</p>
        <p className="break-words text-[var(--text-secondary)]">{reason}</p>
        {reason !== text && (
          <details className="mt-1 text-[11px] text-[var(--text-muted)]">
            <summary className="w-fit cursor-default hover:text-[var(--text-primary)]">Details</summary>
            <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono">{text}</pre>
          </details>
        )}
      </div>
    </div>
  );
}
