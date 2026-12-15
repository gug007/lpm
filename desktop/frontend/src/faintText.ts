import { mix, rgb } from "./importedTheme";

// The chat's muted gray, how much of the terminal's text is in it: a step line
// is never louder than this, and on a theme with little contrast no quieter.
const MUTED = 76;
const FAINTEST = 60;
const READABLE = 4.6;

function luminance(color: string): number | null {
  const channels = rgb(color);
  if (!channels) return null;
  const [r, g, b] = channels.map((v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  if (x === null || y === null) return 0;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** The percent of a terminal theme's text in its faintest gray that small text still reads in. */
export function faintShare(fg: string, bg: string): number {
  for (let share = FAINTEST; share < MUTED; share++) {
    if (contrast(mix(bg, fg, share / 100), bg) >= READABLE) return share;
  }
  return MUTED;
}
