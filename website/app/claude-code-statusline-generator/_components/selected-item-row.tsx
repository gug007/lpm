import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { ChevronDown, ChevronUp, GripVertical, X } from "lucide-react";
import { PickerBadge } from "./picker-badge";
import type { DragHandlers } from "./picker-use-drag-reorder";

const ICON_BUTTON =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 disabled:pointer-events-none disabled:opacity-30 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-white";

export function SelectedItemRow({
  id,
  label,
  preview,
  previewClassName,
  badge,
  detail,
  controls,
  first,
  last,
  dragging,
  shifting,
  style,
  hintId,
  drag,
  onHandleKey,
  onUp,
  onDown,
  onRemove,
}: {
  id: string;
  label: string;
  preview: string;
  previewClassName?: string;
  badge?: string;
  detail?: ReactNode;
  controls?: ReactNode;
  first: boolean;
  last: boolean;
  dragging: boolean;
  shifting: boolean;
  style?: CSSProperties;
  hintId: string;
  drag: DragHandlers;
  onHandleKey: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  return (
    <li
      data-row={id}
      style={style}
      className={`relative flex items-center gap-0.5 rounded-xl border bg-background py-1.5 pl-0.5 pr-1 ${
        dragging
          ? "border-gray-300 shadow-xl shadow-black/10 dark:border-gray-600 dark:shadow-black/60"
          : "border-gray-200 dark:border-gray-800"
      } ${shifting ? "motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out" : ""}`}
    >
      <button
        type="button"
        data-control="handle"
        aria-label={`Reorder ${label}`}
        aria-describedby={hintId}
        title="Drag to reorder"
        onKeyDown={onHandleKey}
        {...drag}
        className={`inline-flex h-9 w-8 shrink-0 touch-none select-none items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:text-gray-500 dark:hover:bg-white/[0.06] dark:hover:text-gray-200 ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <GripVertical className="h-4 w-4" aria-hidden />
      </button>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-0.5 pl-0.5">
        <p className="flex min-w-0 max-w-full items-center gap-1.5 text-sm font-medium text-gray-900 dark:text-gray-100">
          <span className="truncate">{label}</span>
          {badge && <PickerBadge>{badge}</PickerBadge>}
        </p>
        {detail ??
          (preview && (
            <span
              className={`min-w-0 max-w-full truncate rounded-md bg-[#080808] px-1.5 font-mono text-[11px] leading-5 ${
                previewClassName ?? "text-zinc-300"
              }`}
            >
              {preview}
            </span>
          ))}
      </div>
      <div className="flex shrink-0 items-center">
        {controls}
        <button
          type="button"
          data-control="up"
          onClick={onUp}
          disabled={first}
          aria-label={`Move ${label} earlier`}
          className={ICON_BUTTON}
        >
          <ChevronUp className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          data-control="down"
          onClick={onDown}
          disabled={last}
          aria-label={`Move ${label} later`}
          className={ICON_BUTTON}
        >
          <ChevronDown className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          data-control="remove"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          className={`${ICON_BUTTON} hover:bg-red-50! hover:text-red-600! dark:hover:bg-red-500/10! dark:hover:text-red-400!`}
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}
