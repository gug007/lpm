import { useContext, type RefObject } from "react";
import { Check, Copy } from "lucide-react";
import type { ExtraProps } from "react-markdown";
import { tableHtml, tableMarkdown } from "../../conversation/tableCopy";
import { copyWithHtml } from "../../copyToClipboard";
import { useConfirmFlash } from "../../hooks/useConfirmFlash";
import { Tooltip } from "../ui/Tooltip";
import { TableContext } from "./tableContext";

// Copies the table it's by, while the pointer or the focus is on it: right of
// its header row, or over the row's end where nothing is free beside it.
export function ConversationTableCopy({
  table,
  node,
  beside,
}: {
  table: RefObject<HTMLTableElement | null>;
  beside: boolean;
} & ExtraProps) {
  const { source } = useContext(TableContext);
  const [copied, flash] = useConfirmFlash();
  const copy = async () => {
    if (table.current && (await copyWithHtml(tableMarkdown(source, node), tableHtml(table.current)))) flash();
  };
  return (
    <span
      data-find-skip
      className={`absolute top-[3px] opacity-0 focus-within:opacity-100 group-hover/table:opacity-100 ${copied ? "opacity-100" : ""} ${beside ? "left-full pl-1" : "right-1"}`}
    >
      <Tooltip content="Copy table" side="right">
        <button
          type="button"
          onClick={() => void copy()}
          aria-label={copied ? "Copied" : "Copy table"}
          className={`flex size-6 items-center justify-center rounded bg-[var(--bg-hover)] ${copied ? "text-[var(--accent-green-text)]" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </button>
      </Tooltip>
    </span>
  );
}
