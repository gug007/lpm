// The agent's video, playing in its own place when a reply with the same file
// takes that place, goes on in the reply from where it was.
let playing: { path: string; at: number; seen: number } | null = null;

// A playing video says where it is about four times a second.
const FRESH_MS = 1000;

export function keepPlaying(path: string, el: HTMLVideoElement): void {
  playing = el.paused ? null : { path, at: el.currentTime, seen: performance.now() };
}

/** Where `path` was playing until just now; null when it wasn't. */
export function wasPlayingAt(path: string): number | null {
  return playing?.path === path && performance.now() - playing.seen < FRESH_MS ? playing.at : null;
}
