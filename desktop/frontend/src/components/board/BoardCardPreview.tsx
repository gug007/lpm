import { useMiniViewScreen } from "../../hooks/useMiniViewScreen";
import { useBoard } from "../../store/board";

// The mini view's own type: 15px lines, 6px above and below.
export const PREVIEW_FRAME = "overflow-hidden border-t border-[var(--border)] px-3 py-1.5 leading-[15px]";
export const previewHeight = (rows: number) => rows * 15 + 12;
/** What scrolled up fades out under the card's head. */
export const PREVIEW_FADE = "[mask-image:linear-gradient(to_bottom,transparent,black_18px)]";
const BOX = `${PREVIEW_FRAME} bg-[var(--terminal-bg)] text-[10.5px]`;

/** In place of a preview there's no screen for. */
export const PREVIEW_NOTE = `${BOX} flex items-center justify-center text-[var(--text-muted)]`;

/** A card's last lines of its agent's terminal, as its mini view shows them. A
 *  tab this window never opened has no screen to read yet. */
export function BoardCardPreview({ terminalId, empty }: { terminalId: string; empty?: string }) {
  const rows = useBoard((s) => s.rows);
  const { lines, alive } = useMiniViewScreen(terminalId, rows);
  const height = previewHeight(rows);
  if (!alive || lines.length === 0) {
    return (
      <div style={{ height }} className={PREVIEW_NOTE}>
        {empty ?? (alive ? "No output yet" : "Open it once to show its output here")}
      </div>
    );
  }
  return (
    <div
      style={{ height }}
      className={`${BOX} flex flex-col justify-end font-mono text-[var(--text-secondary)] ${PREVIEW_FADE}`}
    >
      {lines.map((line, i) => (
        <div key={i} className="shrink-0 truncate whitespace-pre">
          {line || " "}
        </div>
      ))}
    </div>
  );
}
