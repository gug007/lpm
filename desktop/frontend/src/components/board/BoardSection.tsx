import type { ReactNode } from "react";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy } from "@dnd-kit/sortable";
import type { BoardSection as Section } from "../../boardModel";
import { useAppStore } from "../../store/app";
import { resolveDuplicateDrop } from "../sidebarLayout";
import { BoardSortableTile } from "./BoardSortableTile";

interface BoardSectionProps {
  section: Section;
  title: string;
  renderCard: (card: Section["cards"][number]) => ReactNode;
}

/** One project and its copies, in the sidebar's order, as cells of the board's
 *  grid: its name over the first. A copy dragged among its siblings moves in
 *  the sidebar too. */
export function BoardSection({ section, title, renderCard }: BoardSectionProps) {
  const reorderDuplicate = useAppStore((s) => s.reorderDuplicate);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const ids = section.cards.map((c) => c.key);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return;
    const parent = section.cards.find((c) => c.key === active.id)?.parent;
    if (!parent) return;
    const siblings = section.cards.filter((c) => c.parent === parent).map((c) => c.key);
    const target = resolveDuplicateDrop(new Map([[parent, siblings]]), parent, String(active.id), String(over.id));
    if (target) void reorderDuplicate(String(active.id), target);
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        {section.cards.map((card, i) => (
          <BoardSortableTile key={card.key} id={card.key} movable={card.parent !== undefined} label={i === 0 ? title : ""}>
            {renderCard(card)}
          </BoardSortableTile>
        ))}
      </SortableContext>
    </DndContext>
  );
}
