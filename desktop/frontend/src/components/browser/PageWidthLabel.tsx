import { fittedWidth } from "./pageSizes";

/** The width picked for the page, and how much smaller it's drawn when its pane
 *  is narrower. */
export function PageWidthLabel({ width, fit }: { width: number; fit: number | null }) {
  return (
    <span
      className="whitespace-nowrap px-1 text-[10px] tabular-nums text-[var(--text-muted)]"
      title={fit === null ? undefined : "Drawn smaller to fit this pane"}
    >
      {fit === null ? width : fittedWidth(width, fit)}
    </span>
  );
}
