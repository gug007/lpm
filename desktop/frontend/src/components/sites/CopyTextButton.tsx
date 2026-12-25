import { copyToClipboard } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { BTN_SECONDARY_SM } from "../ui/buttons";

// Copies `text`, and says so in place.
export function CopyTextButton({
  label,
  text,
}: {
  label: string;
  text: string;
}) {
  const [copied, flashCopied] = useConfirmFlash();
  return (
    <button
      type="button"
      className={BTN_SECONDARY_SM}
      onClick={() =>
        void copyToClipboard(text).then((ok) => ok && flashCopied())
      }
    >
      {copied ? "Copied" : label}
    </button>
  );
}
