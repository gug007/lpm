import { Check } from "lucide-react";
import { SetClipboardText } from "../../bridge/commands";
import { useConfirmFlash } from "../hooks/useConfirmFlash";
import { toast } from "../notifications/toast";
import { CopyIcon } from "./icons";

/** The new pull request's address, with a copy button that answers in place. */
export function CreatedPrLink({ link }: { link: string }) {
  const [copied, flashCopied] = useConfirmFlash();

  const copy = async () => {
    try {
      await SetClipboardText(link);
      flashCopied();
    } catch (err) {
      toast.error(`Copy failed: ${err}`);
    }
  };

  return (
    <div className="flex w-full items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] py-1 pl-3 pr-1">
      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-[var(--text-secondary)]" title={link}>
        {link}
      </span>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy link"}
        title={copied ? "Copied" : "Copy link"}
        className={`shrink-0 rounded-md p-1.5 transition-colors hover:bg-[var(--bg-hover)] ${
          copied ? "text-[var(--accent-green)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        }`}
      >
        {copied ? <Check size={13} /> : <CopyIcon size={13} />}
      </button>
    </div>
  );
}
