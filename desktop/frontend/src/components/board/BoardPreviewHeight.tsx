import { useState } from "react";
import { PREVIEW_ROWS_MAX, PREVIEW_ROWS_MIN } from "../../boardModel";
import { useBoard } from "../../store/board";
import { SegmentedControl } from "../ui/SegmentedControl";

const OPTIONS = ["5", "8", "15"].map((rows) => ({ value: rows, label: rows }));

/** How many lines a preview shows: one of the usual heights, or any number
 *  typed in, which the cards behind the menu take as it's typed. */
export function BoardPreviewHeight() {
  const rows = useBoard((s) => s.rows);
  const setRows = useBoard((s) => s.setRows);
  // What's in the field while it isn't a height yet: "1" on the way to "12".
  const [draft, setDraft] = useState<string | null>(null);

  const type = (text: string) => {
    setDraft(text);
    const typed = Number(text);
    if (typed >= PREVIEW_ROWS_MIN) setRows(typed);
  };
  const settle = () => {
    if (draft) setRows(Number(draft));
    setDraft(null);
  };

  return (
    <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
      <SegmentedControl
        compact
        fullWidth
        value={String(rows)}
        options={OPTIONS}
        onChange={(value) => {
          setDraft(null);
          setRows(Number(value));
        }}
        ariaLabel="Preview height in lines"
      />
      or
      <input
        type="number"
        min={PREVIEW_ROWS_MIN}
        max={PREVIEW_ROWS_MAX}
        step={1}
        value={draft ?? rows}
        onChange={(e) => type(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={settle}
        onKeyDown={(e) => e.key === "Enter" && settle()}
        aria-label="Custom preview height in lines"
        title={`Any height from ${PREVIEW_ROWS_MIN} to ${PREVIEW_ROWS_MAX} lines`}
        className="h-7 w-12 shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 text-[11px] tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--text-muted)]"
      />
      lines
    </div>
  );
}
