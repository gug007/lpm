import { Tooltip } from "../ui/Tooltip";
import { squeezedText } from "./pageSizes";

/** The width picked for the page, and the one it really has when its pane is
 *  narrower. */
export function PageWidthLabel({ width, squeezed }: { width: number; squeezed: number | null }) {
  if (squeezed === null) {
    return <span className="px-1 text-[10px] tabular-nums text-[var(--text-muted)]">{width}</span>;
  }
  return (
    <Tooltip content={squeezedText(squeezed, width)} side="bottom" maxLines={3}>
      <span className="whitespace-nowrap px-1 text-[10px] tabular-nums text-[var(--accent-amber-text)]">
        <span aria-hidden>
          {squeezed} of {width}
        </span>
        <span className="sr-only">{squeezedText(squeezed, width)}</span>
      </span>
    </Tooltip>
  );
}
