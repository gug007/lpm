import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { CheckIcon, CopyIcon } from "../icons";
import { ICON_ACTION } from "../ui/buttons";

// Copies the note as it was written, Markdown marks and all.
export function CopyNoteButton({ text }: { text: string }) {
  const [copied, flashCopied] = useConfirmFlash();
  return (
    <button
      type="button"
      onClick={() => void copyToClipboard(text).then((ok) => ok && flashCopied())}
      className={`${ICON_ACTION} ${copied ? "text-[var(--accent-green-text)]!" : ""}`}
      aria-label={copied ? "Copied" : "Copy note"}
      title={copied ? "Copied" : "Copy"}
    >
      {copied ? <CheckIcon /> : <CopyIcon size={14} />}
    </button>
  );
}
