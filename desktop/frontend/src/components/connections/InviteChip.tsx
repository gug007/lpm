import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";

// The invite string as one copy-and-hand-off object. The chip truncates; the
// button carries the whole action.
export function InviteChip({ invite }: { invite: string }) {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = async () => {
    if (await copyToClipboard(invite)) flashCopied();
  };

  return (
    <div className="flex items-stretch gap-2">
      <code
        title={invite}
        className="min-w-0 flex-1 self-center truncate rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] px-3 py-2 font-mono text-xs text-[var(--text-secondary)]"
      >
        {invite}
      </code>
      <button
        onClick={() => void copy()}
        className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
          copied
            ? "bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)] text-[var(--accent-green-text)]"
            : "bg-[var(--text-primary)] text-[var(--bg-primary)] hover:opacity-85"
        }`}
      >
        {copied ? "Copied" : "Copy invite"}
      </button>
    </div>
  );
}
