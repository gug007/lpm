import { useMemo } from "react";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Play } from "lucide-react";
import { moved, queuedIn } from "../sendLater/queue";
import { reorderQueued, resumeQueued } from "../sendLater/queueActions";
import { queueHeading } from "../sendLater/status";
import { TONE_TEXT } from "../sendLater/toneStyles";
import { useSendLater } from "../store/sendLater";
import { ComposerQueueRow } from "./ComposerQueueRow";

// The prompts sent to this tab while its agent worked, held until it finishes:
// each can go back into the input, be taken off, go into the turn now, or move
// up or down the line. A stop holds them all until Resume.
export function ComposerQueue({ historyKey, label }: { historyKey: string; label: string }) {
  const all = useSendLater((s) => s.items);
  const holds = useSendLater((s) => s.holds);
  const items = useMemo(() => queuedIn(all, historyKey), [all, historyKey]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  if (items.length === 0) return null;
  const heading = queueHeading(items, holds, label);
  const ids = items.map((item) => item.id);

  const move = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    reorderQueued(historyKey, moved(ids, from, to));
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over) move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <div className="mb-1.5 flex flex-col gap-0.5">
      <div className="flex min-w-0 items-center gap-2 px-1 pb-0.5">
        <span
          role="status"
          className={`min-w-0 flex-1 text-[11px] ${heading.paused ? TONE_TEXT.waiting : "text-[var(--composer-fg-muted)]"}`}
        >
          {heading.text}
        </span>
        {heading.resumable && (
          <button
            type="button"
            onClick={() => resumeQueued(historyKey)}
            title="Send the first one now, then the rest as each turn ends"
            className="flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[12.5px] font-medium text-[var(--accent-blue-text)] hover:bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)]"
          >
            <Play aria-hidden size={12} />
            Resume
          </button>
        )}
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div role="list" className="flex flex-col gap-0.5">
            {items.map((item, i) => (
              <ComposerQueueRow
                key={item.id}
                item={item}
                place={items.length > 1 ? { at: i + 1, of: items.length } : undefined}
                onMove={(delta) => move(i, i + delta)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
