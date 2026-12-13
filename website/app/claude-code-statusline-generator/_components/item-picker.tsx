import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { GripVertical } from "lucide-react";
import { AddItemChips, type ChipGroup } from "./add-item-chips";
import type { Preset } from "./claude-items";
import { PickerEmptyState } from "./picker-empty-state";
import { popIn } from "./picker-motion";
import { PickerUndoPill } from "./picker-undo-pill";
import { useDragReorder } from "./picker-use-drag-reorder";
import { SelectedItemRow } from "./selected-item-row";

type PickerRow = {
  id: string;
  label: string;
  preview: string;
  previewClassName?: string;
  badge?: string;
};

type Removed = { id: string; label: string; index: number };
type Pick = (from: number, count: number) => number;

const UNDO_MS = 5000;

const KEY_MOVES: Record<string, Pick> = {
  ArrowUp: (from) => from - 1,
  ArrowDown: (from) => from + 1,
  Home: () => 0,
  End: (_, count) => count - 1,
};

const moveTo = (ids: string[], id: string, to: number) => {
  const from = ids.indexOf(id);
  const target = Math.max(0, Math.min(ids.length - 1, to));
  if (from < 0 || target === from) return ids;
  const next = ids.filter((entry) => entry !== id);
  next.splice(target, 0, id);
  return next;
};

export function ItemPicker({
  rows,
  groups,
  accent,
  searchable,
  starter,
  onChange,
  renderControls,
  renderDetail,
}: {
  rows: PickerRow[];
  groups: ChipGroup[];
  accent: string;
  searchable?: boolean;
  starter: Preset;
  onChange: (ids: string[]) => void;
  renderControls?: (id: string, label: string) => ReactNode;
  renderDetail?: (id: string) => ReactNode;
}) {
  const ids = rows.map((row) => row.id);
  const hintId = useId();
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [message, setMessage] = useState("");
  const paletteRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<number | null>(null);
  const popId = useRef<string | null>(null);
  const focusTarget = useRef<{ id: string; control: string } | null>(null);

  const update = (change: (prev: string[]) => string[]) => {
    const next = change(ids);
    if (next !== ids) onChange(next);
  };

  const labelOf = (id: string) =>
    rows.find((row) => row.id === id)?.label ??
    groups.flatMap((group) => group.items).find((item) => item.id === id)?.label ??
    id;

  const moveItem = (id: string, pick: Pick, control: string | null) => {
    const from = ids.indexOf(id);
    const target = Math.max(0, Math.min(ids.length - 1, pick(from, ids.length)));
    if (from < 0 || target === from) return;
    update((prev) => moveTo(prev, id, target));
    if (control) focusTarget.current = { id, control };
    setMessage(`${labelOf(id)} moved to position ${target + 1} of ${ids.length}.`);
  };

  const { listRef, view, handlers, rowStyle } = useDragReorder((from, to) => {
    const id = ids[from];
    if (id) moveItem(id, () => to, null);
  });

  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);

  useLayoutEffect(() => {
    const palette = paletteRef.current;
    if (anchor.current !== null && palette) {
      const target = palette.getBoundingClientRect().top + window.scrollY - anchor.current;
      anchor.current = null;
      if (Math.abs(target - window.scrollY) > 0.5) {
        window.scrollTo({ top: target, behavior: "instant" });
      }
    }
    const list = listRef.current;
    const rowOf = (id: string) => list?.querySelector(`[data-row="${CSS.escape(id)}"]`);
    if (popId.current) {
      popIn(rowOf(popId.current), accent);
      popId.current = null;
    }
    const focus = focusTarget.current;
    if (focus) {
      focusTarget.current = null;
      const row = rowOf(focus.id);
      const control =
        row?.querySelector<HTMLElement>(`[data-control="${focus.control}"]:not(:disabled)`) ??
        row?.querySelector<HTMLElement>('[data-control="handle"]');
      if (control && document.activeElement !== control) control.focus();
    }
  });

  const add = (id: string, at?: number) => {
    update((prev) => {
      if (prev.includes(id)) return prev;
      const index = at === undefined ? prev.length : Math.min(at, prev.length);
      return [...prev.slice(0, index), id, ...prev.slice(index)];
    });
    popId.current = id;
    setMessage(`${labelOf(id)} added.`);
  };

  const remove = (id: string, moveFocus: boolean) => {
    const index = ids.indexOf(id);
    if (index < 0) return;
    update((prev) => prev.filter((entry) => entry !== id));
    setRemoved({ id, label: labelOf(id), index });
    setMessage(`${labelOf(id)} removed. Undo is available for a few seconds.`);
    const neighbour = ids[index + 1] ?? ids[index - 1];
    if (moveFocus && neighbour) focusTarget.current = { id: neighbour, control: "remove" };
  };

  const toggle = (id: string) => {
    const palette = paletteRef.current;
    if (palette) anchor.current = palette.getBoundingClientRect().top;
    if (ids.includes(id)) remove(id, false);
    else add(id);
  };

  const undo = () => {
    if (!removed) return;
    add(removed.id, removed.index);
    focusTarget.current = { id: removed.id, control: "handle" };
    setRemoved(null);
  };

  const onHandleKey = (id: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const pick = KEY_MOVES[event.key];
    if (!pick) return;
    event.preventDefault();
    moveItem(id, pick, "handle");
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
            Your line
            <span className="font-normal text-gray-500 dark:text-gray-400">, left to right</span>
          </p>
          {removed ? (
            <PickerUndoPill key={removed.id} label={removed.label} onUndo={undo} />
          ) : (
            rows.length > 1 && (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                <GripVertical className="h-3.5 w-3.5" aria-hidden />
                Drag to reorder
              </span>
            )
          )}
        </div>
        <p id={hintId} className="sr-only">
          Drag to reorder, or press the up and down arrow keys.
        </p>
        <p className="sr-only" aria-live="polite">
          {message}
        </p>
        {rows.length === 0 ? (
          <PickerEmptyState starter={starter} onStart={(items) => update(() => items)} />
        ) : (
          <div className="relative">
            {view && view.to !== view.from && (
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 rounded-xl border-2 border-dashed"
                style={{
                  top: view.slotTop,
                  height: view.slotHeight,
                  borderColor: accent,
                  backgroundColor: `${accent}0d`,
                }}
              />
            )}
            <ol ref={listRef} className="space-y-1.5">
              {rows.map((row, index) => (
                <SelectedItemRow
                  key={row.id}
                  id={row.id}
                  label={row.label}
                  preview={row.preview}
                  previewClassName={row.previewClassName}
                  badge={row.badge}
                  detail={renderDetail?.(row.id)}
                  controls={renderControls?.(row.id, row.label)}
                  first={index === 0}
                  last={index === rows.length - 1}
                  dragging={view?.from === index}
                  shifting={Boolean(view) && view?.from !== index}
                  style={rowStyle(index)}
                  hintId={hintId}
                  drag={handlers(index)}
                  onHandleKey={onHandleKey(row.id)}
                  onUp={() => moveItem(row.id, (from) => from - 1, "up")}
                  onDown={() => moveItem(row.id, (from) => from + 1, "down")}
                  onRemove={() => remove(row.id, true)}
                />
              ))}
            </ol>
          </div>
        )}
      </div>
      <div ref={paletteRef}>
        <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          Add or take out items
        </p>
        <AddItemChips
          groups={groups}
          selected={ids}
          accent={accent}
          searchable={searchable}
          onToggle={toggle}
        />
      </div>
    </div>
  );
}
