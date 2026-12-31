import { FocusMainWindow } from "../../bridge/commands";
import { getDiagnosticSurface } from "../diagnostics";
import { useAppStore } from "../store/app";
import { insertComposerText } from "../store/composerDrafts";
import { isLive, supportHistoryKey, useSupportChat } from "./supportChatStore";
import { editSupportDraft, openSupportDraft } from "./supportDraft";

const VIEW = "support";
const WITH = `${VIEW}:`;

// What is written already stays, with the new words under it.
function fill(text: string): void {
  const { chat } = useSupportChat.getState();
  if (chat && isLive(chat)) {
    insertComposerText(chat.terminalId, supportHistoryKey(chat.id), text, true);
    return;
  }
  const value = openSupportDraft();
  if (value.text.includes(text)) return;
  editSupportDraft({ ...value, text: value.text.trim() ? `${value.text.trimEnd()}\n\n${text}` : text });
}

/** Opens Support with `text` in the message, not sent. Support lives in the
 *  main window, so a detached one asks for it there. */
export function getHelpWith(text: string): void {
  if (getDiagnosticSurface() !== "main") {
    void FocusMainWindow(undefined, `${WITH}${text}`).catch(() => {});
    return;
  }
  fill(text);
  useAppStore.getState().setSupportOpen(true);
}

/** Opens Support when `view` asks for it. False when it names another page. */
export function openSupportView(view: string): boolean {
  if (view !== VIEW && !view.startsWith(WITH)) return false;
  if (view.startsWith(WITH)) fill(view.slice(WITH.length));
  useAppStore.getState().setSupportOpen(true);
  return true;
}
