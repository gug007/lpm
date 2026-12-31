import { useEffect, useRef } from "react";
import { normalizeError, redactDiagnosticString } from "../../diagnostics";
import { copyErrorReport } from "../../errorReport";
import { useConfirmFlashFor } from "../../hooks/useConfirmFlash";
import { getHelpWith } from "../../support/getHelp";
import type { ErrorFallbackProps } from "./ErrorBoundary";
import { BTN_PRIMARY_TONE } from "./buttons";

const BUTTON = "rounded-md px-3 py-1 text-[11px] font-medium";
const QUIET = `${BUTTON} border border-[var(--border)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`;

const COPIED_MS = 2000;
const COPY_LABEL = { copied: "Copied", failed: "Couldn't copy" };

// In place of a tab that broke, so the rest of the window goes on.
export function TabCrashed({
  what,
  focused,
  error,
  componentStack,
  reset,
}: ErrorFallbackProps & {
  /** "Files tab", "Disk app". */
  what: string;
  focused: boolean;
}) {
  const reload = useRef<HTMLButtonElement>(null);
  const [copy, flashCopy] = useConfirmFlashFor<keyof typeof COPY_LABEL>();
  const title = `The ${what} stopped working`;
  const reason = redactDiagnosticString(normalizeError(error).message).trim();

  useEffect(() => {
    if (focused) reload.current?.focus();
  }, [focused]);

  return (
    <div role="alert" className="flex h-full min-h-0 w-full flex-1 flex-col items-center justify-center gap-3 bg-[var(--bg-primary)] px-6 text-center">
      <p className="text-[13px] font-medium text-[var(--text-primary)]">{title}</p>
      <p className="-mt-1.5 text-xs text-[var(--text-secondary)]">The rest of lpm goes on. Your files are not affected.</p>
      {reason && (
        <code
          title={reason}
          className="line-clamp-3 max-w-[420px] select-text break-words rounded-lg border border-[var(--border)] px-2.5 py-1.5 font-mono text-[11.5px] leading-normal text-[var(--text-secondary)]"
        >
          {reason}
        </code>
      )}
      <div className="flex gap-2">
        <button ref={reload} type="button" onClick={reset} className={`${BUTTON} ${BTN_PRIMARY_TONE}`}>
          Reload
        </button>
        <button
          type="button"
          onClick={() => void copyErrorReport(error, componentStack).then((ok) => flashCopy(ok ? "copied" : "failed", COPIED_MS))}
          className={QUIET}
        >
          <span aria-live="polite">{copy ? COPY_LABEL[copy] : "Copy error"}</span>
        </button>
        <button type="button" onClick={() => getHelpWith(reason ? `${title}: ${reason}` : title)} className={QUIET}>
          Get help
        </button>
      </div>
    </div>
  );
}
