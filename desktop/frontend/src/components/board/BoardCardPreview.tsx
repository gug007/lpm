import { PREVIEW_SIZES } from "../../boardModel";
import { useMiniViewScreen } from "../../hooks/useMiniViewScreen";
import { useBoard } from "../../store/board";

// The mini view's own type: 15px lines, 6px above and below.
const BOX =
  "overflow-hidden border-t border-[var(--border)] bg-[var(--terminal-bg)] px-3 py-1.5 text-[10.5px] leading-[15px]";
const LINE_HEIGHT = 15;
const PADDING = 12;

/** In place of a preview there's no screen for. */
export const PREVIEW_NOTE = `${BOX} flex items-center justify-center text-[var(--text-muted)]`;

/** A card's last lines of its agent's terminal, as its mini view shows them. A
 *  tab this window never opened has no screen to read yet. */
export function BoardCardPreview({ terminalId }: { terminalId: string }) {
  const { rows } = PREVIEW_SIZES[useBoard((s) => s.size)];
  const { lines, alive } = useMiniViewScreen(terminalId, rows);
  const height = rows * LINE_HEIGHT + PADDING;
  if (!alive) {
    return (
      <div style={{ height }} className={PREVIEW_NOTE}>
        Open it once to show its output here
      </div>
    );
  }
  return (
    <div
      style={{ height }}
      className={`${BOX} flex flex-col justify-end font-mono text-[var(--text-secondary)] [mask-image:linear-gradient(to_bottom,transparent,black_18px)]`}
    >
      {lines.map((line, i) => (
        <div key={i} className="shrink-0 truncate whitespace-pre">
          {line || " "}
        </div>
      ))}
    </div>
  );
}
