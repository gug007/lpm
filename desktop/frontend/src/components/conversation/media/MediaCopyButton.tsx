import { Check, Copy, X } from "lucide-react";
import { useConfirmFlashFor } from "../../../hooks/useConfirmFlash";
import { copyImage } from "./copyImage";
import { MediaOverlayButton } from "./MediaOverlayButton";

export function MediaCopyButton({ src }: { src: string | null }) {
  const [copied, flash] = useConfirmFlashFor<boolean>();
  const copy = () => {
    if (!src) return;
    copyImage(src).then(
      () => flash(true),
      () => flash(false, 2500),
    );
  };
  return (
    <MediaOverlayButton
      label={copied === null ? "Copy image" : copied ? "Copied" : "Couldn't copy"}
      icon={copied === null ? Copy : copied ? Check : X}
      onClick={copy}
    />
  );
}
