// A take this long is work: throwing it away asks first.
export const LONG_TAKE_MS = 15_000;

export function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
