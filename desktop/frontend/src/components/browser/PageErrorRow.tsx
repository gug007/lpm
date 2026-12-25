import { ChevronRight, CircleX, Unplug } from "lucide-react";
import { errorPlace, KIND_LABEL, shortRequest, type PageError } from "./pageErrors";

interface PageErrorRowProps {
  error: PageError;
  open: boolean;
  onToggle: () => void;
}

/** One error in the page's list: what it says and where, and on click its full
 *  text and stack, as it would be sent. */
export function PageErrorRow({ error, open, onToggle }: PageErrorRowProps) {
  const Icon = error.kind === "request" ? Unplug : CircleX;
  const place = errorPlace(error, true);
  return (
    <div className={open ? "bg-[var(--bg-hover)]" : ""}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title={open ? "Back to all errors" : "Show this error, and fix only it"}
        className="flex w-full min-w-0 items-start gap-2 px-3 py-1.5 text-left text-[11px] text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-hover)]"
      >
        <Icon size={12} className="mt-0.5 shrink-0 text-[var(--accent-red)]" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 break-words">{error.message}</span>
          {error.request && <span className="truncate">{shortRequest(error)}</span>}
          <span className="truncate text-[10px] text-[var(--text-muted)]">
            {[KIND_LABEL[error.kind], place].filter(Boolean).join(" · ")}
          </span>
        </span>
        {error.count > 1 && (
          <span className="shrink-0 text-[10px] tabular-nums text-[var(--text-muted)]">×{error.count}</span>
        )}
        <ChevronRight size={12} className={`mt-0.5 shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <pre className="mx-3 mb-2 max-h-48 select-text overflow-auto whitespace-pre-wrap break-words rounded-md bg-[var(--bg-secondary)] px-2 py-1.5 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)]">
          {[error.message, error.request, errorPlace(error), error.stack].filter(Boolean).join("\n\n")}
        </pre>
      )}
    </div>
  );
}
