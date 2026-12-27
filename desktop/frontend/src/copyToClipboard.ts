import { SetClipboardText } from "../bridge/commands";
import { toast } from "./notifications/toast";

/** Copies without a word: for a control that says itself whether it worked. */
export async function writeClipboard(text: string): Promise<boolean> {
  try {
    await SetClipboardText(text);
    return true;
  } catch {
    return false;
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  const ok = await writeClipboard(text);
  if (!ok) toast.error("Copy failed");
  return ok;
}

/** Copies `html` for what pastes it, such as a spreadsheet, and `text` for the
 *  rest. A webview that refuses both at once gets the text. */
export async function copyWithHtml(text: string, html: string): Promise<boolean> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    const blob = (type: string, value: string) => new Blob([value], { type });
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "text/plain": blob("text/plain", text), "text/html": blob("text/html", html) }),
      ]);
      return true;
    } catch {
      // Refused: the backend writes the text.
    }
  }
  return copyToClipboard(text);
}
