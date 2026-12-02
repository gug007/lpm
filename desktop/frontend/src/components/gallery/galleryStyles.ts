// How tall a row of tiles starts before it stretches to fill the width.
export const GALLERY_ROW_PX = 168;

// A label laid over a tile: readable on any picture, in either theme.
export const GALLERY_BADGE =
  "pointer-events-none absolute rounded-[5px] bg-[rgba(20,20,20,0.72)] px-1.5 py-[3px] text-[10.5px] font-medium leading-[1.2] text-white";

// The viewer is dark whatever the theme, like a photo app's.
export const VIEWER_BUTTON =
  "flex items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-white/10";

export const DETAILS_HEADING = "text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]";

export const DETAILS_ACTION =
  "inline-flex items-center gap-1.5 rounded-md px-1.5 py-[3px] text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
