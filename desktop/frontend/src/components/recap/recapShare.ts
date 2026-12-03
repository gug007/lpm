import { SavePngImage, SharePngImage } from "../../../bridge/commands";
import { BrowserOpenURL } from "../../../bridge/runtime";
import { blobBase64, copyPng } from "../../copyPng";
import { toWindowPoints } from "../../interfaceZoom";
import type { RecapTheme } from "./recapCardTheme";
import { recapImage } from "./recapImage";
import { recapCaption, type RecapView } from "./weeklyRecapModel";

export type RecapNetwork = "x" | "linkedin";

const COMPOSE: Record<RecapNetwork, (caption: string) => string> = {
  x: (caption) => `https://x.com/intent/post?text=${encodeURIComponent(caption)}`,
  linkedin: (caption) =>
    `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(caption)}`,
};

const fileName = (view: RecapView) => `${view.title} ${view.range}`;

/** Copies the card as a PNG. */
export function copyRecapImage(view: RecapView, theme: RecapTheme): Promise<void> {
  return copyPng(recapImage(view, theme));
}

/** Saves the card to Downloads; returns where. */
export async function saveRecapImage(view: RecapView, theme: RecapTheme): Promise<string> {
  return SavePngImage(await blobBase64(await recapImage(view, theme)), fileName(view));
}

/** Hands the card to the system share sheet, pointing from `from`. */
export async function shareRecapImage(
  view: RecapView,
  theme: RecapTheme,
  from: DOMRect,
): Promise<void> {
  const anchor = toWindowPoints({ x: from.x, y: from.y, width: from.width, height: from.height });
  await SharePngImage(await blobBase64(await recapImage(view, theme)), fileName(view), anchor);
}

/** Opens a new post with the caption. The networks' share links take text,
 *  never an image, so the card goes in by hand: pasted on X, attached as a
 *  file on LinkedIn, whose post box ignores a pasted image. */
export function openRecapPost(view: RecapView, network: RecapNetwork): void {
  BrowserOpenURL(COMPOSE[network](recapCaption(view)));
}
