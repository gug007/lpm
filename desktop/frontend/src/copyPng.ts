import { CopyPngImage } from "../bridge/commands";

export function blobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the image"));
    reader.readAsDataURL(blob);
  });
}

/** Puts a PNG on the clipboard. The write starts before the PNG is ready so it
 *  stays tied to the click; a webview that refuses it hands the PNG to the
 *  backend instead. */
export async function copyPng(png: Promise<Blob>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
      return;
    } catch {
      // Refused: fall through to the backend.
    }
  }
  await CopyPngImage(await blobBase64(await png));
}
