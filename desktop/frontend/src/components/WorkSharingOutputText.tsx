import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { FAILURE_TEXT, LOG_TEXT } from "../checkLog";
import { outputPieces, type Tone } from "../workOutput";

const NEAR_END_PX = 24;

const TONES: Record<Tone, string | undefined> = {
  failed: FAILURE_TEXT,
  passed: "text-[color-mix(in_srgb,var(--accent-green)_60%,var(--terminal-fg))]",
  plain: undefined,
};

// It stays at the end as more comes, until scrolled away from there. The clock
// beside it doesn't draw it again.
export const WorkSharingOutputText = memo(function WorkSharingOutputText({ text, label }: { text: string; label: string }) {
  const scroller = useRef<HTMLPreElement>(null);
  const atEnd = useRef(true);
  const pieces = useMemo(() => outputPieces(text), [text]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [pieces]);

  return (
    <pre
      ref={scroller}
      tabIndex={0}
      aria-label={label}
      onScroll={(e) => {
        const el = e.currentTarget;
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END_PX;
      }}
      className={`min-h-0 flex-1 select-text overflow-y-auto whitespace-pre-wrap px-[11px] py-[9px] font-mono text-[11px] leading-[17px] outline-none [overflow-wrap:anywhere] ${LOG_TEXT}`}
    >
      {pieces.map((piece, i) => (
        <div key={i} className={TONES[piece.tone]}>
          {piece.text}
        </div>
      ))}
    </pre>
  );
});
