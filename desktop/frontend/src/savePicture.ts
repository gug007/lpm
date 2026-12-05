import { SaveClipboardImage, UploadClipboardImageForTerminal } from "../bridge/commands";
import { peerSlugOf } from "./peer/markers";

/** A picture saved where terminal `terminalId` can read it, the way a pasted
 *  image is: uploaded to the computer a paired project's terminal runs on, a
 *  temp file otherwise. Null when it couldn't be saved. */
export async function savePicture(terminalId: string | undefined, b64: string, mime: string): Promise<string | null> {
  try {
    const path =
      terminalId && peerSlugOf(terminalId)
        ? await UploadClipboardImageForTerminal(terminalId, b64, mime)
        : await SaveClipboardImage(b64, mime);
    return typeof path === "string" && path ? path : null;
  } catch {
    return null;
  }
}
