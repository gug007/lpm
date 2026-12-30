import { useCallback, useEffect, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { NotesReadAttachment } from "../../../bridge/commands";
import type { notes } from "../../../bridge/models";
import { toast } from "../../notifications/toast";
import { base64ToBytes, bytesToBlobUrl } from "../../download";
import { logDiagnostic } from "../../diagnostics";
import { DownloadIcon, XIcon } from "../icons";
import { Modal } from "../ui/Modal";
import { NoteFileText } from "./NoteFileText";
import { mayBeText, textOf } from "./noteText";
import { formatSize } from "./notesFormat";
import { saveAttachment } from "./saveAttachment";

const LIGHTBOX_BTN =
  "rounded-md bg-black/60 p-1.5 text-white transition-colors hover:bg-black/80";

interface NoteAttachmentProps {
  projectName: string;
  attachment: notes.Attachment;
}

export function NoteAttachment({ projectName, attachment }: NoteAttachmentProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const isImage = attachment.mimeType?.startsWith("image/");

  // Ref-tracked so StrictMode's double-invocation doesn't revoke the live URL
  // before <img> finishes loading.
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isImage) return;
    let cancelled = false;
    (async () => {
      try {
        const b64 = await NotesReadAttachment(projectName, attachment.hash);
        if (cancelled) return;
        const u = bytesToBlobUrl(
          base64ToBytes(b64),
          attachment.mimeType || "application/octet-stream",
        );
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = u;
        setUrl(u);
      } catch (err) {
        logDiagnostic(
          "warn",
          "notes.attachment_preview_failed",
          "Attachment preview could not be loaded",
          { hash: attachment.hash, error: err },
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectName, attachment.hash, attachment.mimeType, isImage]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const download = () => void saveAttachment(projectName, attachment);
  // Read when it is asked for and let go of with Hide, never written anywhere.
  const readable = !isImage && mayBeText(attachment);
  const [text, setText] = useState<string | null>(null);
  const hide = useCallback(() => setText(null), []);
  const openText = async () => {
    let read: string | null;
    try {
      read = textOf(base64ToBytes(await NotesReadAttachment(projectName, attachment.hash)));
    } catch (err) {
      toast.error(`Open: ${err}`);
      return;
    }
    if (read === null) download();
    else setText(read);
  };

  if (text !== null) {
    return <NoteFileText attachment={attachment} text={text} onSave={download} onHide={hide} />;
  }

  if (isImage && url) {
    return (
      <>
        <button
          onClick={() => setLightboxOpen(true)}
          className="overflow-hidden rounded-lg border border-[var(--border)] transition-opacity hover:opacity-90"
          title={`${attachment.name} · ${formatSize(attachment.size)} — click to view`}
        >
          <img src={url} alt={attachment.name} className="max-h-56 max-w-xs object-contain" />
        </button>
        <Modal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          backdropClassName="bg-black/80"
          containerClassName="p-6"
          contentClassName="flex max-h-full max-w-full items-center justify-center"
        >
          <img src={url} alt={attachment.name} className="max-h-[90vh] max-w-[90vw] object-contain" />
          <div className="absolute right-2 top-2 flex gap-1">
            <button onClick={download} className={LIGHTBOX_BTN} title="Download">
              <DownloadIcon />
            </button>
            <button onClick={() => setLightboxOpen(false)} className={LIGHTBOX_BTN} title="Close">
              <XIcon />
            </button>
          </div>
        </Modal>
      </>
    );
  }

  return (
    <button
      onClick={readable ? () => void openText() : download}
      className="flex items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-1.5 text-[12px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      title={readable ? `Read ${attachment.name}` : `Download ${attachment.name}`}
    >
      {readable ? <FileText size={14} strokeWidth={1.8} aria-hidden="true" /> : <DownloadIcon />}
      <span className="max-w-[220px] truncate">{attachment.name}</span>
      <span className="text-[11px] text-[var(--text-muted)]">{formatSize(attachment.size)}</span>
    </button>
  );
}
