import { SetClipboardText } from "../bridge/commands";
import { toast } from "./notifications/toast";

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await SetClipboardText(text);
    return true;
  } catch {
    toast.error("Copy failed");
    return false;
  }
}
