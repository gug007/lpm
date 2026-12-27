import { useEffect } from "react";
import { useComposerUnsent } from "../../hooks/useComposerUnsent";
import { setComposerWriting } from "../../store/composerWriting";
import { PencilIcon } from "../icons";
import { Tooltip } from "../ui/Tooltip";

const WHAT = "Unsent prompt";

// On a tab that isn't in front, whose input holds a prompt that was never sent.
export function UnsentTabMark({ terminalId }: { terminalId: string }) {
  const unsent = useComposerUnsent(terminalId);
  // Text kept since before a restart hasn't been in a composer yet, so nothing
  // has raised the flag that falls when the phone sends or clears it.
  useEffect(() => {
    if (unsent) setComposerWriting(terminalId, true);
  }, [terminalId, unsent]);
  if (!unsent) return null;
  return (
    <Tooltip content={WHAT} side="bottom">
      <span role="img" aria-label={WHAT} className="flex shrink-0 items-center opacity-80">
        <PencilIcon size={11} />
      </span>
    </Tooltip>
  );
}
