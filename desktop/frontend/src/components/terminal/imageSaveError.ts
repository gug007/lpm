import { logDiagnostic } from "../../diagnostics";
import { toast } from "../../notifications/toast";

export function showImageSaveError(err: unknown, title = "Couldn't paste the image") {
  logDiagnostic("warn", "clipboard.image_save_failed", "Clipboard image could not be saved", err);
  toast.error(title, { id: "image-save-failed", description: err instanceof Error ? err.message : String(err) });
}
