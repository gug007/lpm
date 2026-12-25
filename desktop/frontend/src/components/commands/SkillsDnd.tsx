import { useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { CommandScope, LpmCommand, OtherSkill } from "../../lpmCommands";
import { type DraggedFolder, folderLabel, type FolderKey, innermostTarget } from "./commandFolders";

interface SkillsDndProps {
  // The skills a dragged one takes along, itself included.
  groupOf: (c: LpmCommand) => LpmCommand[];
  onSkills: (cs: LpmCommand[], key: FolderKey) => void;
  onOther: (skill: OtherSkill, scope: CommandScope, key: FolderKey, intoGroup: boolean) => void;
  onFolder: (folder: DraggedFolder, key: FolderKey) => void;
  children: ReactNode;
}

// Dragging in the Skills tree: what's under the pointer, and where a drop sends it.
export function SkillsDnd({ groupOf, onSkills, onOther, onFolder, children }: SkillsDndProps) {
  const [dragging, setDragging] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  const onDragStart = ({ active }: DragStartEvent) => {
    const { command, other, folder } = active.data.current ?? {};
    const group = command ? groupOf(command as LpmCommand).length : 1;
    setDragging(folder ? folderLabel(folder.name) : group > 1 ? `${group} skills` : `/${(command ?? other)?.name}`);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const key = over?.data.current?.folderKey as FolderKey | undefined;
    if (!key) return;
    const { command, other, folder, scope } = active.data.current ?? {};
    const intoGroup = !!over?.data.current?.otherGroup;
    if (folder) {
      if (!intoGroup) onFolder(folder as DraggedFolder, key);
    } else if (other) onOther(other as OtherSkill, scope as CommandScope, key, intoGroup);
    else if (command) onSkills(groupOf(command as LpmCommand), key);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={innermostTarget}
      onDragStart={onDragStart}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <span className="inline-flex rounded-md border border-[var(--accent-cyan)]/50 bg-[var(--bg-secondary)] px-2.5 py-1 font-mono text-[12.5px] text-[var(--accent-cyan)] shadow-lg">
            {dragging}
          </span>
        )}
      </DragOverlay>
    </DndContext>
  );
}
