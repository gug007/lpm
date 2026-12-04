import type { CustomWorkStatus, WorkStatus } from "../types";
import { useWorkStatusShortcutRecorder } from "../hooks/useWorkStatusShortcutRecorder";
import { formatShortcut, parseShortcut } from "../shortcutParse";
import { useWorkStatusesStore } from "../store/workStatuses";
import {
  sameWorkStatus,
  workStatusChoiceKey,
  workStatusLabel,
  workStatusMenu,
  type WorkStatusChoice,
} from "../workStatus";
import { PlusIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { SortableItem, SortableList } from "./ui/SortableList";
import { WorkStatusMenuRow } from "./WorkStatusMenuRow";

export interface WorkStatusMenuItemsProps {
  current?: WorkStatus;
  custom: CustomWorkStatus[];
  order?: string[];
  // `null` clears.
  onPick: (choice: WorkStatusChoice | null) => void;
  onAdd: () => void;
  onEdit: (entry: CustomWorkStatus) => void;
  onRemove: (entry: CustomWorkStatus) => void;
  onReorder: (order: string[]) => void;
  onClose: () => void;
}

function shortcutText(combo: string | undefined): string | undefined {
  const parsed = combo ? parseShortcut(combo) : null;
  return parsed ? formatShortcut(parsed) : undefined;
}

/** What the Status menu lists, wherever it opens: every status in the order
 *  the user keeps them — drag a row to change it, hover one to give it keys,
 *  or one of yours to edit or remove it — then a way to add more and Clear
 *  once something is set. */
export function WorkStatusMenuItems({
  current,
  custom,
  order,
  onPick,
  onAdd,
  onEdit,
  onRemove,
  onReorder,
  onClose,
}: WorkStatusMenuItemsProps) {
  const shortcuts = useWorkStatusesStore((s) => s.shortcuts);
  const recorder = useWorkStatusShortcutRecorder();
  const then = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const menu = workStatusMenu(custom, order);
  const own = new Map(custom.map((s) => [s.label, s]));
  return (
    <>
      <SortableList ids={menu.map(workStatusChoiceKey)} onReorder={onReorder}>
        {menu.map((choice) => {
          const key = workStatusChoiceKey(choice);
          const entry = choice.input.state === "custom" ? own.get(choice.label) : undefined;
          return (
            <SortableItem key={key} id={key}>
              <WorkStatusMenuRow
                label={choice.label}
                emoji={choice.emoji}
                current={sameWorkStatus(current, choice.input)}
                asks={choice.asksNote}
                onPick={then(() => onPick(choice))}
                shortcut={shortcutText(shortcuts?.[key])}
                recording={recorder.recordingKey === key ? recorder.prompt : undefined}
                onRecord={() => recorder.toggle(key)}
                actions={
                  entry && {
                    onEdit: then(() => onEdit(entry)),
                    onRemove: then(() => onRemove(entry)),
                  }
                }
              />
            </SortableItem>
          );
        })}
      </SortableList>
      <ContextMenuSeparator />
      <ContextMenuItem label="Add status…" icon={<PlusIcon />} onClick={then(onAdd)} />
      {current && (
        <ContextMenuItem
          label={`Clear ${workStatusLabel(current)}`}
          icon={<span className="block w-3.5" />}
          destructive
          onClick={then(() => onPick(null))}
        />
      )}
    </>
  );
}
