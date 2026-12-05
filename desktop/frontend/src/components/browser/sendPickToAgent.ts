import { useAppStore } from "../../store/app";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import { savePicture } from "../../savePicture";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import { mentionTarget } from "../files/mentionInAgent";
import { pickPromptText, type BrowserPick } from "./pickPrompt";

export interface SentPick {
  target: TerminalTargetInfo;
  // Whether its picture made it in; it's left out when it couldn't be saved.
  pictured: boolean;
}

/** The pick into the input of the project's agent (whichever input the project
 *  showed last), on lines of its own with its picture as a chip. An input that
 *  isn't on screen is opened and brought into view. Null when the project has
 *  no terminal to take it. */
export async function sendPickToAgent(projectName: string, pick: BrowserPick): Promise<SentPick | null> {
  const target = mentionTarget(projectName);
  if (!target) return null;
  const path = pick.image ? await savePicture(target.id, pick.image, "image/png") : null;
  const images: Record<string, string> = path ? { "1": path } : {};
  if (!insertComposerText(target.id, target.historyKey, pickPromptText(pick, !!path), true, images)) {
    useComposerStore.getState().setOpen(true);
    useAppStore.getState().focusProjectTerminal(projectName, target.id);
  }
  return { target, pictured: !!path };
}
