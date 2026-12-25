interface Load {
  landed: Promise<boolean>;
  wanted: () => boolean;
}

// The "@" picks still loading into each prompt: an issue, a diff or a log takes
// a moment to read, and until then the prompt holds only the "@…" that was typed.
export function createPickLoads() {
  const loads = new Map<string, Set<Load>>();
  // The send each prompt holds back. A later one takes its place.
  const waiting = new Map<string, object>();
  return {
    // `picked` says whether what was picked is in the prompt, and `wanted` whether
    // its "@…" still is: one deleted since holds nothing back.
    add(prompt: string, picked: Promise<boolean>, wanted: () => boolean): void {
      const load = { landed: picked.catch(() => false), wanted };
      const all = loads.get(prompt) ?? new Set<Load>();
      loads.set(prompt, all.add(load));
      void load.landed.then(() => {
        all.delete(load);
        if (all.size === 0 && loads.get(prompt) === all) loads.delete(prompt);
      });
    },
    // Whether the prompt is still loading something. If so `settled` runs once
    // that is over, however often it's asked meanwhile, and says whether all of
    // it landed.
    holds(prompt: string, settled: (landed: boolean) => void): boolean {
      const awaited = [...(loads.get(prompt) ?? [])].filter((load) => load.wanted());
      if (awaited.length === 0) {
        waiting.delete(prompt);
        return false;
      }
      const hold = {};
      waiting.set(prompt, hold);
      void Promise.all(awaited.map((load) => load.landed)).then((each) => {
        if (waiting.get(prompt) !== hold) return;
        waiting.delete(prompt);
        settled(each.every(Boolean));
      });
      return true;
    },
  };
}
