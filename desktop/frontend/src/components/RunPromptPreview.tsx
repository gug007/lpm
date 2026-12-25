import type { ComposerValue } from "../composerValue";
import { ImageIcon } from "./icons";

interface RunPromptPreviewProps {
  prompt: ComposerValue;
  onEdit: () => void;
}

// The first lines of the prompt Run in duplicates is about to send. Clicking it
// goes to where it's edited.
export function RunPromptPreview({ prompt, onEdit }: RunPromptPreviewProps) {
  const text = prompt.text.replace(/\[Image #\d+\]/g, " ").replace(/\s+/g, " ").trim();
  const files = prompt.images.length;
  return (
    <button
      type="button"
      onClick={onEdit}
      title="Edit the prompt"
      className="mt-2 flex w-full flex-col gap-1 rounded-r-md border-l-2 border-[var(--border)] py-1.5 pl-3 pr-2 text-left text-[12px] leading-snug text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:border-[var(--accent-cyan)] focus-visible:text-[var(--text-primary)]"
    >
      {text && <span className="line-clamp-2 [overflow-wrap:anywhere]">{text}</span>}
      {files > 0 && (
        <span className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <ImageIcon size={11} />
          {files === 1 ? "1 attachment" : `${files} attachments`}
        </span>
      )}
      {!text && files === 0 && <span className="text-[var(--text-muted)]">No prompt. Click to write one.</span>}
    </button>
  );
}
