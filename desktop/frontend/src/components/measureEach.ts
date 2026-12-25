// Two at a time: a folder with node_modules can take seconds, and every walk
// competes for the same disk.
const PARALLEL = 2;

/** Measures each of `things`, `parallel` at a time, handing over each result as
 *  it lands (null when it can't be measured). The returned function stops it. */
export function measureEach<T, K = string>(
  things: readonly K[],
  measure: (thing: K) => Promise<T | null>,
  done: (thing: K, value: T | null) => void,
  parallel = PARALLEL,
): () => void {
  let cancelled = false;
  const queue = [...things];
  const worker = async () => {
    for (let thing = queue.shift(); thing !== undefined && !cancelled; thing = queue.shift()) {
      const value = await measure(thing).catch(() => null);
      if (!cancelled) done(thing, value);
    }
  };
  void Promise.all(Array.from({ length: parallel }, worker));
  return () => {
    cancelled = true;
  };
}
