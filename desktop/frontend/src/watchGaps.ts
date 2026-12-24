// A window watches only the project in front, and one on a paired computer only
// while connected to it. What changes in between raises no event, so the views
// that keep what they read are told once the project is watched again.
const lapsed = new Set<string>();
const listeners = new Set<(root: string) => void>();

export function noteWatchStopped(root: string): void {
  lapsed.add(root);
}

export function noteWatchStarted(root: string): void {
  if (!lapsed.delete(root)) return;
  for (const listener of [...listeners]) listener(root);
}

export function onWatchResumed(listener: (root: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
