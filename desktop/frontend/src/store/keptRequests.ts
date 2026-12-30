// What one view asks of another that may not be on screen yet, kept a minute by
// the key of whoever it's for.
const KEEP_MS = 60_000;

export interface KeptRequests<T> {
  set: (key: string, value: T) => void;
  /** Tells a view that's on screen already, in another pane. */
  on: (listener: () => void) => () => void;
  take: (key: string) => T | null;
}

export function keptRequests<T>(): KeptRequests<T> {
  const kept = new Map<string, { value: T; at: number }>();
  const listeners = new Set<() => void>();
  return {
    set: (key, value) => {
      kept.set(key, { value, at: Date.now() });
      listeners.forEach((listener) => listener());
    },
    on: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    take: (key) => {
      const found = kept.get(key);
      kept.delete(key);
      return found && Date.now() - found.at < KEEP_MS ? found.value : null;
    },
  };
}
