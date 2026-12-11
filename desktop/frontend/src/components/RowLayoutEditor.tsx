import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDragBodyAttribute } from "../hooks/useDragBodyAttribute";
import { detailInfo, type LayoutDetail } from "../layoutDetail";
import type { LayoutLine } from "../layoutLines";
import {
  TRAY_ZONE,
  dropIndex,
  itemsFromLines,
  linesFromItems,
  placeAt,
  sameItems,
  type LayoutStageProps,
  type RowDrop,
  type ZoneItems,
} from "../rowLayoutDnd";
import { RowLayoutChipGhost } from "./RowLayoutChipGhost";
import { RowLayoutTray } from "./RowLayoutTray";

interface RowLayoutEditorProps<D extends LayoutDetail> {
  lines: LayoutLine<D>[];
  onChange: (lines: LayoutLine<D>[]) => void;
  // Every detail it can place, in the tray's order, and the tray's groups.
  all: readonly D[];
  groups: { label: string; details: D[] }[];
  // What the lines belong to: "row" or "card".
  noun: string;
  valueOf: (detail: D) => string | undefined;
  // The drawn copy of the row or card, with every side of every line a place to drop.
  renderStage: (stage: LayoutStageProps<D>) => ReactNode;
}

const SECTION_LABEL = "text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]";
const HINT = "text-[11.5px] text-[var(--text-muted)]";

function pointerX(e: DragMoveEvent): number {
  return (e.activatorEvent as PointerEvent).clientX + e.delta.x;
}

/** A builder's layout and tray, with drag and drop between them. */
export function RowLayoutEditor<D extends LayoutDetail>({
  lines,
  onChange,
  all,
  groups,
  noun,
  valueOf,
  renderStage,
}: RowLayoutEditorProps<D>) {
  const committed = useMemo(() => itemsFromLines(lines, all), [lines, all]);
  // A drop stays drawn until the saved layout comes back, so nothing jumps
  // back for the moment the save takes.
  const [held, setHeld] = useState<ZoneItems<D> | null>(null);
  const [active, setActive] = useState<D | null>(null);
  const [drop, setDrop] = useState<RowDrop | null>(null);
  const dropRef = useRef<RowDrop | null>(null);
  const [picked, setPicked] = useState<D | null>(null);
  const justDropped = useRef(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const items = held ?? committed;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  useDragBodyAttribute(active !== null);

  useEffect(() => setHeld(null), [committed]);

  const commit = (next: ZoneItems<D>) => {
    if (sameItems(next, items)) return;
    setHeld(next);
    onChange(linesFromItems(next, lines.length));
  };

  const aimAt = (next: RowDrop | null) => {
    const cur = dropRef.current;
    if (cur?.zone === next?.zone && cur?.index === next?.index) return;
    dropRef.current = next;
    setDrop(next);
  };

  const endDrag = () => {
    setActive(null);
    aimAt(null);
  };

  const onDragStart = ({ active: a }: DragStartEvent) => {
    setPicked(null);
    setActive(String(a.id) as D);
  };

  // Where the detail would land: a side's details don't move aside while one
  // passes, so the place is read from where they're drawn. The zone comes from
  // this move's collisions; `over` still holds the one before.
  const onDragMove = (e: DragMoveEvent) => {
    const hit = e.collisions?.[0]?.id ?? null;
    const zone = hit === null ? null : String(hit);
    if (!zone) return aimAt(null);
    if (zone === TRAY_ZONE) return aimAt({ zone, index: 0 });
    const side = rootRef.current?.querySelector(`[data-row-side="${zone}"]`);
    const boxes = [...(side?.querySelectorAll<HTMLElement>("[data-row-item]") ?? [])]
      .filter((el) => el.dataset.rowItem !== String(e.active.id))
      .map((el) => el.getBoundingClientRect());
    aimAt({ zone, index: dropIndex(pointerX(e), boxes) });
  };

  const onDragEnd = ({ active: a }: DragEndEvent) => {
    const at = dropRef.current;
    // A drop that ends where it began still clicks the detail: that click isn't a pick.
    justDropped.current = true;
    setTimeout(() => {
      justDropped.current = false;
    }, 0);
    endDrag();
    if (at) commit(placeAt(items, String(a.id) as D, at.zone, at.index, all));
  };

  const pick = (detail: D) => {
    if (!justDropped.current) setPicked((p) => (p === detail ? null : detail));
  };
  const hide = (detail: D) => {
    commit(placeAt(items, detail, TRAY_ZONE, 0, all));
    if (picked === detail) setPicked(null);
  };
  const putHere = (zone: string, index: number) => {
    if (picked) commit(placeAt(items, picked, zone, index, all));
    setPicked(null);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragOver={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={endDrag}
    >
      <div ref={rootRef} className="contents">
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2.5">
            <h3 className={SECTION_LABEL}>Layout</h3>
            <span className={HINT}>
              {picked
                ? `Press + where ${detailInfo(picked).label} should go`
                : "Hover a detail to move it or hide it"}
            </span>
          </div>
          {renderStage({
            items,
            active,
            drop: drop?.zone === TRAY_ZONE ? null : drop,
            picked,
            onPick: pick,
            onHide: hide,
            onPutHere: putHere,
          })}
        </section>
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline gap-2.5">
            <h3 className={SECTION_LABEL}>Details</h3>
            <span className={HINT}>Not on the {noun} yet. Drag one onto it.</span>
          </div>
          <RowLayoutTray
            details={items[TRAY_ZONE] ?? []}
            groups={groups}
            noun={noun}
            valueOf={valueOf}
            dragging={active !== null}
            over={drop?.zone === TRAY_ZONE}
            picked={picked}
            canHidePicked={picked !== null && lines.some((l) => l.left.includes(picked) || l.right.includes(picked))}
            onPick={pick}
            onHidePicked={() => picked && hide(picked)}
          />
        </section>
      </div>
      <DragOverlay className="pointer-events-none" dropAnimation={null}>
        {active && <RowLayoutChipGhost detail={active} />}
      </DragOverlay>
    </DndContext>
  );
}
