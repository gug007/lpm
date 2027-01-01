import { Copy, FileText } from "lucide-react";
import { copyToClipboard } from "../../copyToClipboard";
import { folderPart } from "../../path";
import { CodeWrapButton } from "../CodeWrapButton";
import { Tooltip } from "../ui/Tooltip";
import { useConversationScope } from "./conversationScope";

const BUTTON =
  "flex h-5 shrink-0 items-center gap-1 rounded-md px-1.5 font-sans font-medium text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

/** Under a title naming the file it's about: the folder that's in, and the ways
 *  to it. */
export function ConversationAskFile({
  path,
  opens,
  wraps,
  changedAt,
}: {
  path: string;
  /** It's there already, to open. */
  opens: boolean;
  /** A line of its code may be too long. */
  wraps: boolean;
  /** The line the edit it's about starts at, which the file opens at. */
  changedAt?: () => number;
}) {
  const { openFile, relative } = useConversationScope();
  const folder = folderPart(relative(path));
  return (
    <div className="-mt-2 flex min-w-0 items-center gap-1 text-xs text-[var(--text-muted)]">
      {folder && (
        <span dir="rtl" title={path} className="min-w-0 truncate font-mono">
          <bdi>{folder}</bdi>
        </span>
      )}
      {opens && (
        <button type="button" onClick={() => openFile(path, changedAt?.())} className={`${BUTTON} ${folder ? "" : "-ml-1.5"}`}>
          <FileText size={12} aria-hidden="true" />
          Open file
        </button>
      )}
      <Tooltip content="Copy path">
        <button type="button" aria-label="Copy path" onClick={() => void copyToClipboard(path)} className={BUTTON}>
          <Copy size={12} aria-hidden="true" />
        </button>
      </Tooltip>
      {wraps && <CodeWrapButton />}
    </div>
  );
}
