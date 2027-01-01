import { Copy, FileText } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { CodeWrapButton } from "../CodeWrapButton";
import { LineCounts } from "../LineCounts";
import { Tooltip } from "../ui/Tooltip";
import { HAIRLINE, MONO, useConversationScope } from "./conversationScope";

export interface DiffFile {
  path: string;
  added?: number;
  removed?: number;
}

const ICON_BUTTON =
  "flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11.5px] text-[var(--text-muted)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// The file an edit changed, over its diff: its name, the folder it's in, how
// many lines went in and out, Wrap when a line may be too long, and the way to
// the file and its path.
export function ConversationDiffHeader({
  file,
  wraps = false,
  changedAt,
}: {
  file: DiffFile;
  wraps?: boolean;
  /** The line its change starts at, which the file opens at. */
  changedAt?: () => number;
}) {
  const { openFile, relative } = useConversationScope();
  const path = relative(file.path);
  const cut = path.lastIndexOf("/");
  const name = path.slice(cut + 1);
  const folder = cut > 0 ? path.slice(0, cut + 1) : "";
  return (
    <div className={`flex h-8 min-w-0 items-center gap-2 border-b pl-2.5 pr-1 ${HAIRLINE}`}>
      <span className={`flex min-w-0 flex-1 items-baseline gap-2 ${MONO}`}>
        <span className="shrink-0 font-semibold text-[var(--text-primary)]">{name}</span>
        {folder && (
          <span dir="rtl" className="min-w-0 truncate text-[var(--text-muted)]">
            <bdi>{folder}</bdi>
          </span>
        )}
      </span>
      {(file.added !== undefined || file.removed !== undefined) && (
        <LineCounts
          added={file.added ?? 0}
          removed={file.removed ?? 0}
          className="shrink-0 font-mono text-xs font-semibold"
        />
      )}
      {wraps && <CodeWrapButton />}
      <button type="button" onClick={() => openFile(file.path, changedAt?.())} className={ICON_BUTTON}>
        <FileText size={12} aria-hidden="true" />
        Open
      </button>
      <Tooltip content="Copy path" side="top">
        <button
          type="button"
          aria-label="Copy path"
          onClick={() => void copyToClipboard(file.path)}
          className={ICON_BUTTON}
        >
          <Copy size={12} aria-hidden="true" />
        </button>
      </Tooltip>
    </div>
  );
}
