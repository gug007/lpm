// The "@" picks still loading into each prompt: an issue, a diff or a log takes
// a moment to read, and until then the prompt holds only the "@…" that was typed.
export function createPickLoads() {
  const loads = new Map<string, Promise<boolean>>();
  const waiting = new Set<string>();
  return {
    // `landed` says whether what was picked is in the prompt.
    add(prompt: string, landed: Promise<boolean>): void {
      const all = Promise.all([loads.get(prompt) ?? true, landed]).then(
        (each) => each.every(Boolean),
        () => false,
      );
      loads.set(prompt, all);
      void all.then(() => {
        if (loads.get(prompt) === all) loads.delete(prompt);
      });
    },
    // Whether the prompt is still loading something. If so `settled` runs once
    // that is over, however often it's asked meanwhile, and says whether all of
    // it landed.
    holds(prompt: string, settled: (landed: boolean) => void): boolean {
      const all = loads.get(prompt);
      if (!all) return false;
      if (waiting.has(prompt)) return true;
      waiting.add(prompt);
      void all.then((landed) => {
        waiting.delete(prompt);
        settled(landed);
      });
      return true;
    },
  };
}
