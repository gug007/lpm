import { useMemo } from "react";
import { hasComposerText } from "../store/composerDrafts";
import { useComposerWriting } from "../store/composerWriting";
import { terminalTarget, useTerminalTargets } from "../store/terminalTargets";

/** Whether a terminal's hidden input holds a prompt that was never sent, one
 *  kept since before a relaunch included. */
export function useComposerUnsent(terminalId: string | null): boolean {
  const writing = useComposerWriting(terminalId ?? "");
  const historyKey = useTerminalTargets(() => (terminalId ? terminalTarget(terminalId)?.historyKey : undefined));
  return useMemo(
    () => terminalId !== null && (writing || hasComposerText(terminalId, historyKey)),
    [terminalId, writing, historyKey],
  );
}
