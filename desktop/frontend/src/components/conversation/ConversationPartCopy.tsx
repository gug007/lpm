import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { toast } from "../../notifications/toast";

// Copies a part whole, folded or cut or not, and shows a check for a moment.
export function ConversationPartCopy({
  text,
  label,
  read,
}: {
  text: string;
  label: string;
  /** Reads all of a part that's cut. */
  read?: () => Promise<string>;
}) {
  const [copied, flash] = useConfirmFlash();
  const copy = async () => {
    try {
      if (await copyToClipboard(read ? await read() : text)) flash();
    } catch {
      toast.error("Copy failed", { description: "Couldn't read the rest of it. Try again in a moment." });
    }
  };
  return (
    <button
      type="button"
      onClick={() => void copy()}
      title={`Copy ${label.toLowerCase()}`}
      aria-label={copied ? "Copied" : `Copy ${label.toLowerCase()}`}
      className={`-my-1 flex size-6 shrink-0 items-center justify-center rounded hover:bg-[var(--bg-hover)] ${copied ? "text-[var(--accent-green-text)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
    >
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
    </button>
  );
}
