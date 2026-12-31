import { chordLabel } from "../../keys";
import type { PageZoom } from "./usePageZoom";

/** The page's zoom while it isn't 100%, and the way back to it. */
export function PageZoomButton({ zoom, disabled }: { zoom: PageZoom; disabled: boolean }) {
  if (zoom.level === 1) return null;
  const level = `${Math.round(zoom.level * 100)}%`;
  return (
    <button
      type="button"
      className="shrink-0 rounded-md px-1.5 py-1 text-[11px] tabular-nums text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:pointer-events-none disabled:opacity-40"
      onClick={() => zoom.step(0)}
      disabled={disabled}
      title={`Back to 100% (${chordLabel({ key: "0", meta: true })})`}
      aria-label={`Page at ${level}. Back to 100%`}
    >
      {level}
    </button>
  );
}
