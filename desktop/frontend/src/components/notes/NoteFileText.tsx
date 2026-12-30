import { useContext, useEffect } from "react";
import { Check, ChevronUp, Copy, Download, FileText } from "lucide-react";
import type { notes } from "../../../bridge/models";
import { copyToClipboard } from "../../copyToClipboard";
import { getLang } from "../../highlight";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { MessageCodeLines } from "../MessageCodeLines";
import { NotesShownContext } from "./notesShown";
import { formatSize } from "./notesFormat";

const BUTTON =
  "flex h-6 items-center gap-1 rounded px-1.5 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
// Colouring a longer one would hold the page up.
const COLOUR_MAX = 100_000;

interface NoteFileTextProps {
  attachment: notes.Attachment;
  text: string;
  onSave: () => void;
  onHide: () => void;
}

/** An attached text file unfolded in its note. It folds back as the tab is
 *  left, so a password in it isn't what the page comes back with. */
export function NoteFileText({ attachment, text, onSave, onHide }: NoteFileTextProps) {
  const shown = useContext(NotesShownContext);
  const [copied, flashCopied] = useConfirmFlash();
  useEffect(() => {
    if (!shown) onHide();
  }, [shown, onHide]);

  return (
    <div className="w-full min-w-0 basis-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]">
      <div className="flex h-8 min-w-0 items-center gap-2 border-b border-[var(--border)] pl-3 pr-1 text-[11.5px] text-[var(--text-muted)]">
        <FileText size={13} aria-hidden="true" className="shrink-0" />
        <span className="min-w-0 truncate text-[12px] text-[var(--text-primary)]">{attachment.name}</span>
        <span className="shrink-0">{formatSize(attachment.size)}</span>
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          <button type="button" onClick={onSave} className={BUTTON}>
            <Download size={12} aria-hidden="true" />
            Save to folder…
          </button>
          <button
            type="button"
            onClick={() => void copyToClipboard(text).then((ok) => ok && flashCopied())}
            className={`${BUTTON} ${copied ? "text-[var(--accent-green-text)]" : ""}`}
          >
            {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" onClick={onHide} className={BUTTON}>
            <ChevronUp size={13} aria-hidden="true" />
            Hide
          </button>
        </span>
      </div>
      <MessageCodeLines code={text.replace(/\n$/, "")} lang={text.length > COLOUR_MAX ? "" : getLang(attachment.name)} />
    </div>
  );
}
