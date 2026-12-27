import { ChevronRight } from "lucide-react";
import type { HeldNews } from "../quietHoursOver";
import { STATUS_ERROR, STATUS_WAITING } from "../types";

const TONE: Record<string, string> = {
  [STATUS_WAITING]: "var(--accent-amber-text)",
  [STATUS_ERROR]: "var(--accent-red-text)",
};

interface HeldNewsRowsProps {
  /** `open` is absent on news that isn't about an agent you can still go to. */
  rows: (HeldNews & { open?: () => void })[];
}

/** What came in during quiet hours, a row each: where, what happened, and for
 *  an agent, the way to its tab. */
export function HeldNewsRows({ rows }: HeldNewsRowsProps) {
  return (
    <div className="toast-rows">
      {rows.map(({ title, text, value, open }, i) => {
        const words = (
          <span>
            <span className="toast-row-title">{title}</span>
            {text && <span style={{ color: value && TONE[value] }}>{text}</span>}
          </span>
        );
        return open ? (
          <button key={i} type="button" className="toast-row" title={`${title}\n${text}`} onClick={open}>
            {words}
            <ChevronRight size={14} aria-hidden />
          </button>
        ) : (
          <div key={i} className="toast-row" title={`${title}\n${text}`}>
            {words}
          </div>
        );
      })}
    </div>
  );
}
