import { useRef, type ClipboardEvent, type RefObject } from "react";
import { useAutoGrowTextarea } from "../../hooks/useAutoGrowTextarea";
import { useDictationHost } from "../../hooks/useDictationHost";
import { DICTATION_AVAILABLE } from "../../hooks/useVoiceDictation";
import { isImeComposing } from "../../imeComposing";
import { enterHint } from "../../shortcutHints";
import { removeNoteDraftFile, setNoteDraftText, useNoteDraft, useSendingNote } from "../../store/noteDrafts";
import { ComposerMicButton } from "../ComposerMicButton";
import { DictationStrip } from "../dictation/DictationStrip";
import { PaperclipIcon, SendIcon } from "../icons";
import { BTN_PRIMARY, ICON_ACTION } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { Tooltip } from "../ui/Tooltip";
import { TEXTAREA_MAX_HEIGHT_PX, formatSize } from "./notesFormat";

interface NotesComposerProps {
  projectName: string;
  // The chat written in; null while there is none.
  chatID: string | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onAddFiles: (files: FileList) => void;
  onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  placeholder: string;
}

// The box under the notes: attachments waiting to go, the field, and its
// attach, dictate and send buttons; a take's recorder has the row meanwhile. It reads the chat's draft itself, so typing
// re-renders only this box.
export function NotesComposer({
  projectName,
  chatID,
  textareaRef,
  fileInputRef,
  onAddFiles,
  onPaste,
  onSend,
  placeholder,
}: NotesComposerProps) {
  const { text, files } = useNoteDraft(projectName, chatID);
  const sending = useSendingNote(projectName, chatID);
  useAutoGrowTextarea(textareaRef, text, TEXTAREA_MAX_HEIGHT_PX);
  const boxRef = useRef<HTMLDivElement>(null);
  const take = useDictationHost(boxRef);
  const recording = take !== null && take !== "error";
  const disabled = !chatID;
  const canSend = !disabled && !sending && !recording && (text.trim().length > 0 || files.length > 0);
  const send = () => {
    if (canSend) onSend();
  };

  return (
    <div
      ref={boxRef}
      data-toast-floor
      data-dictation-scope
      data-dictation-project={projectName}
      className={`${CARD_CLASS} transition-colors focus-within:border-[var(--text-muted)]`}
    >
      {chatID && files.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] px-3 py-2">
          {files.map((p) => (
            <div
              key={p.id}
              className="flex items-center gap-1.5 rounded-md bg-[var(--bg-hover)] px-2 py-1 text-[12px] text-[var(--text-secondary)]"
            >
              <PaperclipIcon />
              <span className="max-w-[160px] truncate">{p.name}</span>
              <span className="text-[11px] text-[var(--text-muted)]">{formatSize(p.size)}</span>
              <button
                onClick={() => removeNoteDraftFile(projectName, chatID, p.id)}
                className="ml-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label={`Remove ${p.name}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <textarea
        ref={textareaRef}
        value={text}
        onChange={(e) => chatID && setNoteDraftText(projectName, chatID, e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        onPaste={onPaste}
        placeholder={placeholder}
        rows={1}
        disabled={disabled}
        className="w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-sm outline-none placeholder:text-[var(--text-muted)] disabled:opacity-60"
        style={{ minHeight: 44, maxHeight: TEXTAREA_MAX_HEIGHT_PX }}
      />
      <div data-dictation-host className="flex items-center justify-between gap-2 px-2 pb-2 pt-0.5">
        {take ? (
          <div className="dictation-tone-app flex min-w-0 flex-1">
            <DictationStrip />
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <Tooltip content="Attach files" side="top">
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
                className={ICON_ACTION}
                aria-label="Attach files"
              >
                <PaperclipIcon />
              </button>
            </Tooltip>
            {DICTATION_AVAILABLE && <ComposerMicButton into={textareaRef} disabled={disabled} tone="app" />}
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) onAddFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <div className={`flex shrink-0 items-center ${recording ? "gap-1.5" : "gap-3"}`}>
          {!take && (
            <span aria-hidden="true" className="hidden text-[12px] text-[var(--text-muted)] sm:inline">
              <kbd className="font-sans">{enterHint()}</kbd> send · <kbd className="font-sans">{enterHint({ shift: true })}</kbd> new
              line · Markdown
            </span>
          )}
          {recording && <ComposerMicButton into={textareaRef} tone="app" />}
          <button
            onClick={send}
            disabled={!canSend}
            className={`${BTN_PRIMARY} flex h-7 items-center gap-1.5`}
            aria-label="Send note"
          >
            <SendIcon />
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
