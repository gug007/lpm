import { copyToClipboard } from "../../../copyToClipboard";
import { useConfirmFlash } from "../../../hooks/useConfirmFlash";
import { CheckIcon, CopyIcon } from "../../icons";

/// Copies the message as written — markdown source, so links and structure
/// survive a paste into another agent or a doc.
export function CopyMessageButton({ text, label = "Copy message" }: { text: string; label?: string }) {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = async () => {
    if (await copyToClipboard(text)) flashCopied();
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      title={copied ? "Copied" : label}
      aria-label={copied ? "Copied" : label}
      className={`-ml-1 flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-secondary)] ${
        copied
          ? "text-[var(--accent-green)]"
          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      }`}
    >
      {copied ? <CheckIcon /> : <CopyIcon size={15} />}
    </button>
  );
}
