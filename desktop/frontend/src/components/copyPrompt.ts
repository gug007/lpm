import { copyToClipboard, copyWithHtml } from "../copyToClipboard";
import { composerCopyHtml, registerCopy, type ComposerClipboardPayload } from "./composerClipboard";

/** Copies a prompt whole. Its attachments come with it into another prompt box. */
export function copyPrompt({ text, images }: ComposerClipboardPayload): Promise<boolean> {
  if (Object.keys(images).length === 0) return copyToClipboard(text);
  return copyWithHtml(text, composerCopyHtml(registerCopy({ text, images }), text));
}
