// A timer longer than 2^31-1 ms (about 24.8 days) runs at once.
const LONGEST = 2 ** 31 - 1;

/** Calls `run` once `at` has passed, waiting in steps when it's further off
 *  than one timer can. Returns the cancel. */
export function timeoutAt(at: number, run: () => void): () => void {
  let id: ReturnType<typeof setTimeout>;
  const wait = () => {
    const left = at - Date.now();
    id = setTimeout(left > LONGEST ? wait : run, Math.min(Math.max(left, 0), LONGEST));
  };
  wait();
  return () => clearTimeout(id);
}
