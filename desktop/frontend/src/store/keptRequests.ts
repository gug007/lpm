// What one view asks of another that may not be on screen yet, kept a minute by
// the key of whoever it's for.
const KEEP_MS = 60_000;

export interface KeptRequests<T> {
  set: (key: string, value: T) => void;
  /** Tells a view that's on screen already, in another pane. */
  on: (listener: () => void) => () => void;
  /** One waits for this key. */
  has: (key: string) => boolean;
  take: (key: string) => T | null;
}

export function keptRequests<T>(): KeptRequests<T> {
  const kept = new Map<string, { value: T; at: number }>();
  const listeners = new Set<() => void>();
  const live = (key: string) => {
    const found = kept.get(key);
    return found && Date.now() - found.at < KEEP_MS ? found : undefined;
  };
  return {
    set: (key, value) => {
      kept.set(key, { value, at: Date.now() });
      listeners.forEach((listener) => listener());
    },
    on: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    has: (key) => live(key) !== undefined,
    take: (key) => {
      const found = live(key);
      kept.delete(key);
      return found ? found.value : null;
    },
  };
}
