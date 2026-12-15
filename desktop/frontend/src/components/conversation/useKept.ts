import { createContext, useCallback, useContext, useState, useSyncExternalStore } from "react";
import type { KeptFolds } from "./keptFolds";

export const ConversationKeptContext = createContext<KeptFolds | null>(null);

/** What a step and a thought are kept open under. */
export const stepKey = (id: string) => `step:${id}`;
export const thoughtKey = (id: string) => `thought:${id}`;

const NO_SUBSCRIBE = () => () => {};

/** The conversation's folds, drawn again when they're shut all at once. */
export function useKeptFolds(): KeptFolds | null {
  const kept = useContext(ConversationKeptContext);
  useSyncExternalStore(kept?.subscribe ?? NO_SUBSCRIBE, () => kept?.shuts ?? 0);
  return kept;
}

// An open-or-shut kept under `key`, `first` until the reader picks; held by the
// component alone where there's no conversation or no key.
export function useKept(key: string | undefined, first = false): [boolean, (open: boolean) => void] {
  const kept = useKeptFolds();
  const shuts = kept?.shuts ?? 0;
  const read = () => (key === undefined ? undefined : kept?.get(key)) ?? first;
  useSyncExternalStore(kept?.subscribe ?? NO_SUBSCRIBE, read);
  const [held, setHeld] = useState(() => ({ key, shuts, open: read() }));
  const current = held.key === key && held.shuts === shuts;
  if (!current) setHeld({ key, shuts, open: read() });
  const set = useCallback(
    (open: boolean) => {
      if (key !== undefined) kept?.set(key, open);
      setHeld({ key, shuts: kept?.shuts ?? 0, open });
    },
    [kept, key],
  );
  return [current && !(kept && key !== undefined) ? held.open : read(), set];
}
