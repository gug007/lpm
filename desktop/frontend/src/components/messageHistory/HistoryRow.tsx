import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { peerSlugOf } from "../../peer/markers";
import { relativeTime } from "../../relativeTime";
import type { HistoryMessage } from "../../store/messageHistory";
import { FolderIcon, StarIcon } from "../icons";
import { HistoryRowActions } from "./HistoryRowActions";
import { HistoryRowLink } from "./HistoryRowLink";
import { HistoryRowSource } from "./HistoryRowSource";
import { HistoryRowText } from "./HistoryRowText";
import { historyRowId } from "./historyRowId";

export interface HistoryRowHandlers {
  onPoint: (message: HistoryMessage, e: MouseEvent) => void;
  onPick: (message: HistoryMessage) => void;
  onSend?: (message: HistoryMessage) => void;
  onCopy: (message: HistoryMessage) => void;
  onOpenFolderMenu: (message: HistoryMessage, anchor: DOMRect) => void;
  onSaveAsCommand: (text: string) => void;
  onToggleFavorite: (message: HistoryMessage) => void;
  onDelete: (message: HistoryMessage) => void;
  // Shows the tab the highlighted message was sent in; absent once it's closed.
  onShowTab?: (message: HistoryMessage) => void;
  // Shows the message whole, or as its row again.
  onShowWhole: (id: string, open: boolean) => void;
  // The highlighted message doesn't fit its row.
  onCut: (id: string, cut: boolean) => void;
}

interface HistoryRowProps extends HistoryRowHandlers {
  message: HistoryMessage;
  index: number;
  active: boolean;
  open: boolean;
  copied: boolean;
  showProject: boolean;
  search: string;
}

// Memoized so unrelated popover state (search, folder menu, confirm-clear)
// doesn't re-render every visible row; props are stable per message.
export const HistoryRow = memo(function HistoryRow({
  message,
  index,
  active,
  open,
  showProject,
  search,
  onPoint,
  onPick,
  onShowTab,
  onShowWhole,
  onCut,
  ...actions
}: HistoryRowProps) {
  const row = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState(false);
  const point = (e: MouseEvent) => onPoint(message, e);
  const showWhole = useCallback((whole: boolean) => onShowWhole(message.id, whole), [onShowWhole, message.id]);

  useEffect(() => {
    if (active) onCut(message.id, cut);
  }, [active, cut, message.id, onCut]);

  useLayoutEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  return (
    <div
      ref={row}
      id={historyRowId(message.id)}
      role="row"
      aria-rowindex={index + 1}
      aria-selected={active}
      data-history-row
      onMouseEnter={point}
      onMouseMove={point}
      className={`relative flex items-start gap-2 rounded-lg pl-2.5 pr-2 transition-colors ${
        active ? "bg-[var(--bg-hover)]" : ""
      }`}
    >
      <div role="gridcell" className="min-w-0 flex-1 cursor-default py-1.5" onClick={() => onPick(message)}>
        <button type="button" tabIndex={-1} className="flex w-full min-w-0 text-left focus-visible:outline-none">
          <HistoryRowText
            text={message.text}
            images={message.images}
            // A message sent to a peer project carries host paths; its slug routes
            // their thumbnails back to the machine they live on.
            slug={peerSlugOf(message.projectName)}
            search={search}
            isDraft={message.isDraft}
            active={active}
            open={open}
            onCut={setCut}
          />
        </button>
        <div className="mt-0.5 flex min-w-0 flex-col items-start gap-0.5">
          <HistoryRowSource
            message={message}
            showProject={showProject}
            search={search}
            onShowTab={active && onShowTab ? () => onShowTab(message) : undefined}
            onShowAll={active && cut && !open ? () => showWhole(true) : undefined}
          />
          {open && (
            <HistoryRowLink onClick={() => showWhole(false)}>
              <span className="py-0.5 text-[11px] font-medium">Show less</span>
            </HistoryRowLink>
          )}
        </div>
      </div>

      {/* Persistent folder/star status glyphs + timestamp, top-aligned to the
          first line so time never floats mid-row on a 2-line message. Stays in
          flow (only opacity toggles) so the body's flex width is the same whether
          the row is highlighted or not — no reflow. */}
      <div
        role="gridcell"
        className={`pointer-events-none flex shrink-0 items-center gap-1.5 pt-2 transition-opacity ${active ? "opacity-0" : ""}`}
      >
        {message.folderId && (
          <span className="text-[var(--accent-blue)] [&>svg]:h-3 [&>svg]:w-3">
            <FolderIcon />
          </span>
        )}
        {message.favorite && (
          <span className="text-amber-400">
            <StarIcon filled size={12} />
          </span>
        )}
        <span className="text-[10px] leading-none tabular-nums text-[var(--text-muted)]">
          {relativeTime(Math.floor(message.at / 1000))}
        </span>
      </div>

      {/* The highlighted row's buttons overlay the right edge — absolute, so they
          reserve no width and cause no reflow. A left gradient dissolves long text
          sliding under them; both reference --bg-hover, the row's own tint, so the
          seam vanishes in light + dark. Only the buttons take the pointer: clicks
          beside them fall straight through to the row body. A message shown whole
          keeps clear of them, so they stay at its top. */}
      <div
        role="gridcell"
        className={`pointer-events-none absolute right-0 top-0 flex items-center transition-opacity ${
          open ? "h-9" : "bottom-0"
        } ${active ? "opacity-100" : "opacity-0"}`}
      >
        <div className="h-full w-10 bg-gradient-to-l from-[var(--bg-hover)] to-transparent" />
        <HistoryRowActions message={message} active={active} {...actions} />
      </div>
    </div>
  );
});
