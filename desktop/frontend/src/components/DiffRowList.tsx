import type { ReactNode } from "react";
import { DiffLongRowList } from "./DiffLongRowList";
import type { DiffRow } from "./diffRows";

// Beyond this many rows only the ones in view mount: ten thousand at once
// stopped the whole window for seconds.
const MOUNT_ALL_MAX = 400;

export interface DiffRowListProps {
  rows: DiffRow[];
  renderRow: (row: DiffRow, index: number) => ReactNode;
}

/** A diff's rows in their own scrolling box, however many there are. */
export function DiffRowList({ rows, renderRow }: DiffRowListProps) {
  if (rows.length > MOUNT_ALL_MAX) return <DiffLongRowList rows={rows} renderRow={renderRow} />;
  return (
    <div className="max-h-[250px] overflow-auto py-1 font-mono text-[11px] leading-[1.6]">
      <div className="min-w-fit">{rows.map(renderRow)}</div>
    </div>
  );
}
