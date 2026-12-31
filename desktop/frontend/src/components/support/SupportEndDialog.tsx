import { useRef } from "react";
import { supportEndingText, type SupportEnding } from "../../support/supportEnding";
import { ConfirmDialog } from "../ui/ConfirmDialog";

// Before New chat ends one that still has something to lose.
export function SupportEndDialog({
  ending,
  agent,
  onKeep,
  onEnd,
}: {
  ending: SupportEnding | null;
  agent: string;
  onKeep: () => void;
  onEnd: () => void;
}) {
  // Kept while the dialog closes.
  const last = useRef(ending);
  if (ending) last.current = ending;
  return (
    <ConfirmDialog
      open={!!ending}
      title="End this support chat?"
      body={last.current && supportEndingText(last.current, agent)}
      cancelLabel="Keep this chat"
      confirmLabel="End chat"
      variant="destructive"
      widthClassName="w-[400px]"
      onCancel={onKeep}
      onConfirm={onEnd}
    />
  );
}
