import { X } from "lucide-react";
import { copyToClipboard } from "../../../copyToClipboard";
import { useConfirmFlash } from "../../../hooks/useConfirmFlash";
import { jobCheckExit } from "../../../jobCheck";
import type { JobHistoryEntry } from "../../../jobsFormat";
import { BTN_SECONDARY_SM } from "../../ui/buttons";

export interface JobCheckSend {
  agent: string;
  disabled: boolean;
  onSend: () => Promise<boolean>;
}

/** Why a finished run's own check failed: the command, how it exited and what it
 *  said, with a way to hand it back to the agent whose run it was. */
export function JobCheckFailure({ entry, send }: { entry: JobHistoryEntry; send?: JobCheckSend }) {
  const [copied, flashCopied] = useConfirmFlash();
  const said = entry.verifyOutput?.trim() ?? "";
  const command = entry.verifyCommand?.trim() ?? "";
  const exit = jobCheckExit(entry);
  const copy = async () => {
    if (await copyToClipboard(said)) flashCopied();
  };
  return (
    <section
      aria-label="Check failed"
      className="mt-3 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 py-1.5 pl-3 pr-1.5">
        <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent-red-text)]">
          <X size={14} strokeWidth={2.2} aria-hidden="true" />
          Check failed
        </span>
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5 text-[12px] text-[var(--text-secondary)]">
          {command && (
            <code title={command} className="min-w-0 truncate font-mono text-[11.5px]">
              {command}
            </code>
          )}
          {exit && (
            <span className="shrink-0 tabular-nums text-[var(--text-muted)]">
              {command && "· "}
              {exit}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {send && (
            <button
              type="button"
              disabled={send.disabled}
              title="Reply to this run with what the check said"
              onClick={() => void send.onSend()}
              className={BTN_SECONDARY_SM}
            >
              Send to {send.agent}
            </button>
          )}
          {said && (
            <button type="button" onClick={() => void copy()} className={BTN_SECONDARY_SM}>
              {copied ? "Copied" : "Copy"}
            </button>
          )}
        </span>
      </div>
      <pre className="m-0 max-h-[340px] select-text overflow-auto whitespace-pre-wrap border-t border-[var(--border)] px-3 py-2.5 font-mono text-[11.5px] leading-[1.55] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
        {said || "It printed nothing."}
      </pre>
    </section>
  );
}
