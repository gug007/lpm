const SIZE = 14;
const STROKE = 2.25;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// How much of a context window is used, as a ring that fills clockwise.
export function ContextRing({ left, low }: { left: number; low: boolean }) {
  const used = Math.min(100, Math.max(0, 100 - left)) / 100;
  return (
    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true" className="shrink-0 -rotate-90">
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={RADIUS}
        fill="none"
        strokeWidth={STROKE}
        className="stroke-[color-mix(in_srgb,var(--composer-fg)_14%,transparent)]"
      />
      <circle
        cx={SIZE / 2}
        cy={SIZE / 2}
        r={RADIUS}
        fill="none"
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeDasharray={`${CIRCUMFERENCE * used} ${CIRCUMFERENCE}`}
        className={low ? "stroke-[var(--accent-amber)]" : "stroke-[var(--composer-fg-secondary)]"}
      />
    </svg>
  );
}
