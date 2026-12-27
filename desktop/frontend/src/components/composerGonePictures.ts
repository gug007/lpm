import { FileExists } from "../../bridge/commands";
import { basename } from "../path";
import { readKey } from "./imageDataUrl";

/** Whether nothing is at a picture's path any more. A computer out of reach can't say, so no. */
export async function pictureGone(path: string, slug: string | null): Promise<boolean> {
  try {
    return (await FileExists(readKey(path, slug))) === false;
  } catch {
    return false;
  }
}

/** One pasted into lpm, which clears those older than a day when it starts (clipboard.rs). */
export const wasPasted = (path: string): boolean => basename(path).startsWith("clipboard-");

export function markGoneChip(chip: HTMLElement): void {
  chip.dataset.thumb = "gone";
  chip.dataset.gone = "";
  chip.classList.replace("cursor-zoom-in", "cursor-default");
}

export function goneChips(editor: HTMLElement): HTMLElement[] {
  return [...editor.querySelectorAll<HTMLElement>("[data-img][data-gone]")];
}
