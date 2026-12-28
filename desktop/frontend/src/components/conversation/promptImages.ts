import type { AgentSessionRef } from "../../agentSession";
import type { ComposerImage } from "../../composerValue";
import { toast } from "../../notifications/toast";
import { savePicture } from "../../savePicture";
import { readPicture } from "./promptPictures";

/** Where a sent prompt's pictures are read, and where the ones saved go. */
export interface PictureSource {
  projectName: string;
  terminalId?: string;
  session: AgentSessionRef;
}

// Each picture is saved once, so taking the same prompt up again reuses its file.
const saved = new Map<string, string>();

async function pictureFile(source: PictureSource, item: string, index: number): Promise<string | null> {
  const key = `${source.terminalId ?? ""}\u0000${source.session.sessionId}\u0000${item}\u0000${index}`;
  const had = saved.get(key);
  if (had) return had;
  const url = await readPicture(source.projectName, source.session, item, index).catch(() => null);
  const parts = url && /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (!parts) return null;
  const path = await savePicture(source.terminalId, parts[2], parts[1]);
  if (path) saved.set(key, path);
  return path;
}

export interface PromptImages {
  images: ComposerImage[];
  /** Pictures that couldn't be read. */
  lost: number;
}

/** The `count` pictures of prompt `item` as the composer's image chips, saved
 *  where its terminal reads them. One that can't be read is left out. */
export async function promptImages(source: PictureSource, item: string, count: number): Promise<PromptImages> {
  const paths = await Promise.all(Array.from({ length: count }, (_, i) => pictureFile(source, item, i)));
  const kept = paths.filter((path): path is string => path !== null);
  return { images: kept.map((path, i) => ({ token: i + 1, path })), lost: count - kept.length };
}

export function sayLost(lost: number): void {
  if (lost > 0) toast.error(lost === 1 ? "Couldn't add the image" : `Couldn't add ${lost} images`);
}

/** The prompt as the composer holds it: each picture a chip ahead of the words. */
export function withImageChips(text: string, images: ComposerImage[]): string {
  return [...images.map((image) => `[Image #${image.token}]`), text].filter(Boolean).join(" ");
}
