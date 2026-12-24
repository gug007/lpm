import { hunkLabel, type DiffRow } from "./diffRows";

export function DiffHunkLine({ row }: { row: Extract<DiffRow, { kind: "hunk" }> }) {
  return (
    <div className="my-0.5 whitespace-pre bg-[var(--accent-blue)]/10 px-3 text-[10.5px] text-[var(--accent-blue-text)] first:mt-0">
      {hunkLabel(row)}
    </div>
  );
}
