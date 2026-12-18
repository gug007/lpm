// The speeds Read aloud offers, in Settings and on a reply's Read aloud card.
export const TTS_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

// The next speed up or down from `speed`, or null past either end. A speed
// that isn't one of them steps to the nearest one that way.
export function stepSpeed(speed: number, by: 1 | -1): number | null {
  const next = by > 0 ? TTS_SPEEDS.find((s) => s > speed) : TTS_SPEEDS.findLast((s) => s < speed);
  return next ?? null;
}
