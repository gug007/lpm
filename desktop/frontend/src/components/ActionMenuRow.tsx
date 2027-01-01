import { useCallback, type CSSProperties } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import type { ActionInfo } from "../types";
import { EmojiLabel } from "./EmojiLabel";
import { actionTextColor } from "../actionColors";
import { MenuRowShortcut } from "./MenuRowShortcut";
import { MenuSplitRow } from "./MenuSplitRow";
import { formatShortcut, parseShortcut } from "../shortcutParse";
import { useActionsActiveId, useActionsSettlingId, useMenuDrop } from "./ActionsDnd";
import { runsOnClick } from "../popup/appTab";
import { useOptionMenu } from "../hooks/useOptionMenu";

const leafClass =
  "flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

// Its own menu is open: the row it is about stays lit.
const MENU_OPEN = "bg-[var(--bg-hover)] text-[var(--text-primary)]";

const insertionLine =
  "pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-[var(--accent-blue)]";

interface Props {
  child: ActionInfo;
  onRun: (child: ActionInfo) => void;
  onDrill: (child: ActionInfo) => void;
}

// Rows are stable: a combined draggable + droppable on the same node so the
// item can start a drag yet never shuffles (no sortable transform). The drag
// itself rides the surrounding DndContext; the DragOverlay follows the cursor
// while this source row ghosts in place.
export function ActionMenuRow({ child, onRun, onDrill }: Props) {
  const { listeners, setNodeRef: setDragRef } = useDraggable({ id: child.name });
  const { setNodeRef: setDropRef } = useDroppable({ id: child.name });
  const setNodeRef = useCallback(
    (node: HTMLElement | null) => {
      setDragRef(node);
      setDropRef(node);
    },
    [setDragRef, setDropRef],
  );

  const optionMenu = useOptionMenu();
  const menuOpen = optionMenu?.shown === child.name;
  const activeId = useActionsActiveId();
  const isDragging = activeId === child.name;
  const settling = useActionsSettlingId() === child.name;
  const menuDrop = useMenuDrop();
  const mode = menuDrop?.target === child.name ? menuDrop.mode : null;

  const style: CSSProperties = { opacity: settling ? 0 : isDragging ? 0.4 : undefined };
  const label = <EmojiLabel emoji={child.emoji} label={child.label} />;
  const hasChildren = !!child.children?.length;
  const parsed = child.shortcut && runsOnClick(child) ? parseShortcut(child.shortcut) : null;
  const shortcut = parsed ? formatShortcut(parsed) : undefined;

  let row;
  if (!hasChildren) {
    row = (
      <button onClick={() => onRun(child)} className={`${leafClass} cursor-grab ${menuOpen ? MENU_OPEN : ""}`}>
        <span
          className="min-w-0 flex-1 truncate"
          style={{ color: actionTextColor(child.color) }}
        >
          {label}
        </span>
        {shortcut && <MenuRowShortcut keys={shortcut} />}
      </button>
    );
  } else if (runsOnClick(child)) {
    row = (
      <MenuSplitRow
        icon={null}
        label={label}
        shortcut={shortcut}
        onRun={() => onRun(child)}
        onConfigure={() => onDrill(child)}
      />
    );
  } else {
    row = (
      <MenuSplitRow
        icon={null}
        label={label}
        hasDefault={false}
        onRun={() => onDrill(child)}
        onConfigure={() => onDrill(child)}
      />
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      onContextMenu={
        optionMenu
          ? (e) => {
              e.stopPropagation();
              optionMenu.open(e, child);
            }
          : undefined
      }
      className={`relative cursor-grab ${menuOpen && hasChildren ? MENU_OPEN : ""}`}
    >
      {row}
      {mode === "before" && <div className={`${insertionLine} top-0 -translate-y-1/2`} />}
      {mode === "after" && <div className={`${insertionLine} bottom-0 translate-y-1/2`} />}
      {mode === "nest" && (
        <div className="pointer-events-none absolute inset-0 rounded-lg bg-[var(--accent-blue)]/15 outline-2 -outline-offset-2 outline-dashed outline-[var(--accent-blue)]" />
      )}
    </div>
  );
}
