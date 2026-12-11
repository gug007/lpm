import { Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// The room the bigger copy of a row or card has between the line numbers and
// the remove-line buttons.
const STAGE_ROOM = 590;
const GUTTER = 44;

interface RowLayoutStageFrameProps {
  lineCount: number;
  maxLines: number;
  // What the lines belong to: "row" or "card".
  noun: string;
  // The copy's own width, before it's drawn bigger: twice the size when it fits.
  width: number;
  canRemove: (line: number) => boolean;
  onRemoveLine: (line: number) => void;
  onAddLine: () => void;
  // The copy, each of its lines marked [data-row-line].
  children: ReactNode;
}

/** Around a builder's copy of a row or card: each line's number beside it, a
 *  button to remove it, and one to add a line under them all. */
export function RowLayoutStageFrame({
  lineCount,
  maxLines,
  noun,
  width,
  canRemove,
  onRemoveLine,
  onAddLine,
  children,
}: RowLayoutStageFrameProps) {
  const zoom = Math.min(2, STAGE_ROOM / width);
  const drawnWidth = Math.round(width * zoom);
  const stageRef = useRef<HTMLDivElement>(null);
  // Each line's middle, measured, so the numbers beside it line up however tall
  // its details draw it.
  const [marks, setMarks] = useState<number[]>([]);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const top = stage.getBoundingClientRect().top + stage.clientTop;
    const next = [...stage.querySelectorAll<HTMLElement>("[data-row-line]")].map((el) => {
      const r = el.getBoundingClientRect();
      return Math.round(r.top + r.height / 2 - top);
    });
    setMarks((prev) => (prev.join() === next.join() ? prev : next));
  });
  const full = lineCount >= maxLines;

  return (
    <div
      ref={stageRef}
      className="relative rounded-xl border border-[var(--border)] bg-[var(--bg-sidebar)] pb-3 pt-3.5"
      style={{ paddingLeft: GUTTER, paddingRight: GUTTER }}
    >
      {marks.map((y, i) => (
        <span
          key={i}
          className="absolute left-3 flex h-5 w-5 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg-primary)] text-[10.5px] font-semibold tabular-nums text-[var(--text-muted)]"
          style={{ top: y - 10 }}
        >
          {i + 1}
        </span>
      ))}
      {marks.map(
        (y, i) =>
          canRemove(i) && (
            <button
              key={`rm${i}`}
              type="button"
              onClick={() => onRemoveLine(i)}
              aria-label={`Remove line ${i + 1}`}
              title={`Remove line ${i + 1}`}
              className="absolute flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] outline-none hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]"
              style={{ top: y - 12, left: GUTTER + drawnWidth + 8 }}
            >
              <Trash2 size={13} />
            </button>
          ),
      )}
      <div style={{ zoom, width }}>{children}</div>
      <button
        type="button"
        onClick={onAddLine}
        disabled={full}
        className="mt-2.5 flex h-[30px] items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] text-[12px] font-medium text-[var(--text-muted)] outline-none hover:border-[var(--accent-cyan)] hover:bg-[var(--accent-cyan)]/8 hover:text-[var(--accent-cyan-text)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)] disabled:pointer-events-none disabled:opacity-60"
        style={{ width: drawnWidth }}
      >
        {full ? (
          `${maxLines} lines is the most a ${noun} can have`
        ) : (
          <>
            <Plus size={12} strokeWidth={2.5} />
            Add a line
          </>
        )}
      </button>
    </div>
  );
}
