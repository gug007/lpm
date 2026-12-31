import { useEffect } from "react";
import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "../copyToClipboard";
import type { CodeMade } from "../hooks/useCodeNow";
import { useConfirmFlash } from "../hooks/useConfirmFlash";
import { useSecondsClock } from "../hooks/useSecondsClock";
import { spacedCode } from "../sites";

// The code a pasted setup key makes, to finish setting it up on the site and
// to see that the key works.
export function CodeNow({ made: { code, until, next } }: { made: CodeMade }) {
  const now = useSecondsClock();
  const [copied, flashCopied] = useConfirmFlash();
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const over = left === 0;

  useEffect(() => {
    if (over) next();
  }, [over, next]);

  return (
    <div className="flex h-4 items-center gap-2.5 text-[11.5px] text-[var(--text-muted)]">
      <span>Code now</span>
      <span className="select-text font-mono text-[14px] font-semibold tracking-[.06em] text-[var(--text-primary)]">
        {spacedCode(code)}
      </span>
      <span className="tabular-nums">{`new one in ${left}s`}</span>
      <button
        type="button"
        onClick={async () => {
          if (await copyToClipboard(code)) flashCopied();
        }}
        className="-my-1 ml-auto flex items-center gap-1.5 rounded-md border border-[var(--border)] px-2 py-0.5 font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)]"
      >
        {copied ? <Check size={12} /> : <Copy size={12} />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
