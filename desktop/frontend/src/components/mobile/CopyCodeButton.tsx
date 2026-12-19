import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";

export function CopyCodeButton({ code }: { code: string }) {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = async () => {
    if (await copyToClipboard(code)) flashCopied();
  };

  return (
    <button
      type="button"
      aria-label="Copy code"
      title={copied ? "Copied" : "Copy code"}
      onClick={() => void copy()}
      className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      {copied ? <Check size={14} className="text-[var(--accent-green)]" /> : <Copy size={14} />}
    </button>
  );
}
