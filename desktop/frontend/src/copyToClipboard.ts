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
