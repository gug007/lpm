import { useMemo, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { DiffRowListProps } from "./DiffRowList";
import { longestRowChars } from "./diffRows";

const ROW_ESTIMATE_PX = 17.6;

/** A long diff's rows, mounted only around what is in view. */
export function DiffLongRowList({ rows, renderRow }: DiffRowListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const width = useMemo(() => ({ width: `${longestRowChars(rows)}ch` }), [rows]);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_ESTIMATE_PX,
    overscan: 20,
  });
  const items = virtualizer.getVirtualItems();
  const top = items[0]?.start ?? 0;
  const bottom = virtualizer.getTotalSize() - (items[items.length - 1]?.end ?? 0);

  return (
    <div ref={scrollRef} className="h-[250px] overflow-auto py-1 font-mono text-[11px] leading-[1.6]">
      <div className="min-w-fit" style={{ paddingTop: top, paddingBottom: bottom }}>
        {items.map((item) => (
          <div key={item.key} data-index={item.index} ref={virtualizer.measureElement} className="flow-root">
            {renderRow(rows[item.index], item.index)}
          </div>
        ))}
        {/* Holds the box as wide as its longest line, so scrolling down doesn't change how far it scrolls sideways. */}
        <div aria-hidden style={width} />
      </div>
    </div>
  );
}
