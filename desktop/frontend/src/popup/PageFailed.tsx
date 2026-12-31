import { Check, CircleAlert, Copy, RotateCw } from "lucide-react";
import { FixWithAgentButton } from "../components/FixWithAgentButton";
import { copyToClipboard } from "../copyToClipboard";
import { useConfirmFlash } from "../hooks/useConfirmFlash";
import { pageFailurePrompt } from "./pageFailurePrompt";
import type { PageFailure } from "./popupTypes";

const BUTTON =
  "inline-flex h-[26px] items-center gap-1.5 rounded-md border border-[var(--border)] px-[9px] text-[11.5px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40";

interface PageFailedProps {
  projectName: string;
  /** The mini app's title. */
  name: string;
  failure: PageFailure;
  /** Whether an agent in the project could do something about it. */
  fixable: boolean;
  retrying: boolean;
  onRetry: () => void;
}

// In place of a mini app's page that couldn't be made or opened: what it's made
// from, what went wrong, and the ways on a failed action's card has.
export function PageFailed({ projectName, name, failure, fixable, retrying, onRetry }: PageFailedProps) {
  const [copied, flashCopied] = useConfirmFlash();
  const { source, command, ended, said } = failure;
  const line = command ? `$ ${source}` : source;
  const copyError = async () => {
    if (await copyToClipboard([line, said].filter(Boolean).join("\n"))) flashCopied();
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto px-4 py-4">
      <div role="alert" className="m-auto w-full max-w-[460px]">
        <div className="flex items-start gap-2">
          <CircleAlert size={15} className="mt-0.5 shrink-0 text-[var(--accent-red)]" />
          <div className="min-w-0 break-words leading-[19px]">
            <span className="text-[13px] font-semibold text-[var(--text-primary)]">{name} couldn’t load</span>
            {command && <span className="ml-2 text-[11.5px] text-[var(--text-muted)]">its command {ended}</span>}
          </div>
        </div>
        <div className="mt-2.5 max-h-[50vh] select-text overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-[var(--bg-primary)] px-3 py-[9px] font-mono text-[11.5px] leading-[1.55] text-[var(--text-primary)]">
          {line && <div className="text-[var(--text-muted)]">{line}</div>}
          <div className={said ? undefined : "text-[var(--text-muted)]"}>{said || "No error printed"}</div>
        </div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {fixable && (
            <FixWithAgentButton
              projectName={projectName}
              prompt={() => pageFailurePrompt(name, failure)}
              description="Opens a new tab with this error"
              align="start"
              className={BUTTON}
            />
          )}
          <button type="button" onClick={onRetry} disabled={retrying} className={BUTTON}>
            <RotateCw size={12} className={retrying ? "animate-spin" : undefined} />
            Try again
          </button>
          <button type="button" onClick={() => void copyError()} className={BUTTON}>
            {copied ? <Check size={12} className="text-[var(--accent-green)]" /> : <Copy size={12} />}
            {copied ? "Copied" : "Copy error"}
          </button>
        </div>
      </div>
    </div>
  );
}
