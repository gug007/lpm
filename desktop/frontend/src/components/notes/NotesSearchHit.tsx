import { Paperclip } from "lucide-react";
import type { notes } from "../../../bridge/models";
import { formatHitDate, formatSize } from "./notesFormat";
import { highlightTokens, type Highlighter } from "./notesHighlight";

interface NotesSearchHitProps {
  hit: notes.SearchHit;
  // The other project it was found in.
  projectLabel?: string;
  highlighter: Highlighter;
  onPick: () => void;
}

export function NotesSearchHit({ hit, projectLabel, highlighter, onPick }: NotesSearchHitProps) {
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        className="flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-hover)]/60"
      >
        <div className="flex max-w-full items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="flex min-w-0 items-center gap-1.5 rounded bg-[var(--bg-hover)] px-1.5 py-0.5 text-[var(--text-secondary)]">
            {projectLabel && (
              <b className="max-w-[180px] shrink-0 truncate font-semibold text-[var(--text-primary)]">{projectLabel}</b>
            )}
            <span className="truncate">{hit.chatTitle}</span>
          </span>
          <span className="shrink-0">{formatHitDate(hit.ts)}</span>
        </div>
        {hit.snippet && (
          <div className="max-w-[720px] whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-primary)]">
            {highlightTokens(hit.snippet, highlighter)}
          </div>
        )}
        {hit.files?.length > 0 && (
          <div className="mt-1 flex max-w-full flex-wrap gap-2">
            {hit.files.map((file: { name: string; size: number }, i: number) => (
              <span
                key={i}
                className="flex min-w-0 items-center gap-2 rounded-md border border-[var(--border)] px-2.5 py-1 text-[12px] text-[var(--text-secondary)]"
              >
                <Paperclip size={13} aria-hidden="true" className="shrink-0" />
                <span className="min-w-0 truncate">{highlightTokens(file.name, highlighter)}</span>
                <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{formatSize(file.size)}</span>
              </span>
            ))}
          </div>
        )}
      </button>
    </li>
  );
}
