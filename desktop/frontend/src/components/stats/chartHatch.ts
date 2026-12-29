/** The background behind a weekend's bars. */
export const WEEKEND_SHADE = "color-mix(in srgb, var(--text-primary) 5%, transparent)";

/** The stripes of a bar that isn't over yet. */
export const hatch = (color: string) =>
  `repeating-linear-gradient(135deg, ${color} 0 3px, color-mix(in srgb, ${color} 35%, transparent) 3px 6px)`;
