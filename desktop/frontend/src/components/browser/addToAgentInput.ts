import { useAppStore } from "../../store/app";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import type { TerminalTargetInfo } from "../../store/terminalTargets";

/** `text` into that tab's input, on lines of its own after what's there, with
 *  `images` as chips. Nothing is sent. An input that isn't on screen is opened
 *  and brought into view. */
export function addToAgentInput(
  projectName: string,
  target: Pick<TerminalTargetInfo, "id" | "historyKey">,
  text: string,
  images: Record<string, string> = {},
): void {
  if (insertComposerText(target.id, target.historyKey, text, true, images)) return;
  useComposerStore.getState().setOpen(true);
  useAppStore.getState().focusProjectTerminal(projectName, target.id);
}
