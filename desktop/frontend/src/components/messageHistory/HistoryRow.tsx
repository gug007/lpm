import { memo, type MouseEvent } from "react";
import { peerSlugOf } from "../../peer/markers";
import { relativeTime } from "../../relativeTime";
import { useAppStore } from "../../store/app";
import type { HistoryMessage } from "../../store/messageHistory";
import { FolderIcon, StarIcon } from "../icons";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { HistoryRowActions } from "./HistoryRowActions";
import { HistoryRowText } from "./HistoryRowText";
import { historyRowId } from "./historyRowId";
import { PhraseMarks } from "./PhraseMarks";

interface HistoryRowProps {
  message: HistoryMessage;
  index: number;
  active: boolean;
  // Name the project it was sent in, among every project's messages.
  showProject: boolean;
  search: string;
  onPoint: (message: HistoryMessage, e: MouseEvent) => void;
  onPick: (message: HistoryMessage) => void;
  onSend?: (message: HistoryMessage) => void;
  onOpenFolderMenu: (message: HistoryMessage, anchor: DOMRect) => void;
  onSaveAsCommand: (text: string) => void;
  onDelete: (message: HistoryMessage) => void;
}

// Memoized so unrelated popover state (search, folder menu, confirm-clear)
// doesn't re-render every visible row; props are stable per message.
export const HistoryRow = memo(function HistoryRow({
  message,
  index,
  active,
  showProject,
  search,
  onPoint,
  onPick,
  ...actions
}: HistoryRowProps) {
  const project = useAppStore((s) => (showProject ? displayNameForProjectName(message.projectName, s.projects) : ""));
  const found = [project, message.terminalLabel].filter(Boolean).join(" · ");
  const point = (e: MouseEvent) => onPoint(message, e);
  return (
    <div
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
      <div role="gridcell" className="min-w-0 flex-1">
        <button
          type="button"
          tabIndex={-1}
          onClick={() => onPick(message)}
          className="flex w-full min-w-0 flex-col gap-0.5 py-1.5 text-left focus-visible:outline-none"
        >
          <HistoryRowText
            text={message.text}
            images={message.images}
            // A message sent to a peer project carries host paths; its slug routes
            // their thumbnails back to the machine they live on.
            slug={peerSlugOf(message.projectName)}
            search={search}
            isDraft={message.isDraft}
          />
          <span className="w-full truncate text-[10px] text-[var(--text-muted)]">
            {message.machineName}
            {message.machineName && found && " · "}
            <PhraseMarks text={found} search={search} />
          </span>
        </button>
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
          beside them fall straight through to the row body. */}
      <div
        role="gridcell"
        className={`pointer-events-none absolute inset-y-0 right-0 flex items-center transition-opacity ${
          active ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="h-full w-10 bg-gradient-to-l from-[var(--bg-hover)] to-transparent" />
        <HistoryRowActions message={message} active={active} {...actions} />
      </div>
    </div>
  );
});
