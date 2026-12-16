import { hex, mix, rgb } from "./importedTheme";

// The chat's muted gray, how much of the terminal's text is in it: a step line
// is never louder than this, and on a theme with little contrast no quieter.
const MUTED = 76;
const FAINTEST = 60;
// As loud as the muted gray gets on such a theme, still short of its text.
const LOUDEST_MUTED = 88;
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

function readableShare(fg: string, bg: string, surface: string, from: number, to: number): number {
  for (let share = from; share < to; share++) {
    if (contrast(mix(bg, fg, share / 100), surface) >= READABLE) return share;
  }
  return to;
}

/** The percent of a terminal theme's text in its faintest gray that small text still reads in. */
export function faintShare(fg: string, bg: string): number {
  return readableShare(fg, bg, bg, FAINTEST, MUTED);
}

/** The percent of a terminal theme's text in its muted gray, which also has to read on a raised panel. */
export function mutedShare(fg: string, bg: string): number {
  return readableShare(fg, bg, mix(bg, fg, 0.08), MUTED, LOUDEST_MUTED);
}

/** A solid color under a translucent wash such as `rgba(0, 0, 0, 0.05)`. */
export function washed(color: string, wash: string): string {
  const parts = /^rgba\(([^)]+)\)$/.exec(wash)?.[1].split(",").map(Number);
  return parts ? mix(color, hex([parts[0], parts[1], parts[2]]), parts[3]) : color;
}

/** `color`, moved toward `strong` only as far as small text needs to read on `surface`. */
export function readableOn(surface: string, color: string, strong: string): string {
  for (let percent = 0; percent < 100; percent++) {
    const text = mix(color, strong, percent / 100);
    if (contrast(text, surface) >= READABLE) return text;
  }
  return strong;
}
