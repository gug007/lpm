import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { BTN_SECONDARY_SM } from "../ui/buttons";

export function CopyCommandButton({ command }: { command: string }) {
  const [copied, flashCopied] = useConfirmFlash();

  return (
    <button
      type="button"
      onClick={() => void copyToClipboard(command).then((ok) => ok && flashCopied())}
      className={`flex shrink-0 items-center gap-1.5 ${BTN_SECONDARY_SM}`}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
