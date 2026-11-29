import type { HostFile } from "../sshProjects";
import { readFileBytes, type FileBytes } from "./fileBytes";

// Long enough to cover a step to a neighbour, short enough that a screenshot
// rewritten since isn't shown from the older read.
const KEEP_MS = 20_000;

const kept = new Map<string, { bytes: Promise<FileBytes>; expiry: ReturnType<typeof setTimeout> }>();
// Reads ahead wait behind the image on screen, so they don't slow it down.
let queue: Promise<unknown> = Promise.resolve();

function keyOf(path: string, host: HostFile | null): string {
  return host ? `${host.root}\0${host.rel}` : path;
}

// Starts reading an image the viewer is likely to show next.
export function readAhead(path: string, host: HostFile | null, maxBytes: number): void {
  const key = keyOf(path, host);
  if (kept.has(key)) return;
  const bytes = queue.then(() => readFileBytes(path, host, maxBytes));
  queue = bytes.catch(() => {});
  kept.set(key, { bytes, expiry: setTimeout(() => kept.delete(key), KEEP_MS) });
}

// Nothing read ahead outlives the viewer that asked for it.
export function forgetReadAhead(): void {
  for (const { expiry } of kept.values()) clearTimeout(expiry);
  kept.clear();
}

// An image's bytes, taken from a read started ahead when a recent one exists.
export function readImageBytes(path: string, host: HostFile | null, maxBytes: number): Promise<FileBytes> {
  const key = keyOf(path, host);
  const entry = kept.get(key);
  if (entry) {
    clearTimeout(entry.expiry);
    kept.delete(key);
    return entry.bytes;
  }
  const bytes = readFileBytes(path, host, maxBytes);
  queue = bytes.catch(() => {});
  return bytes;
}
