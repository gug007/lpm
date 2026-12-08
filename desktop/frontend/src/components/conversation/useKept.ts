import { createContext, useCallback, useContext, useState } from "react";

// Whether each part of the conversation the reader opened is open, by key,
// for as long as the conversation shows. Only the rows near the screen are
// drawn, so a row scrolled away and back is drawn anew and reads it from here.
export const ConversationKeptContext = createContext<Map<string, boolean> | null>(null);

/** What a step and a thought are kept open under. */
export const stepKey = (id: string) => `step:${id}`;
export const thoughtKey = (id: string) => `thought:${id}`;

// An open-or-shut kept under `key`, shut until the reader picks; held by the
// component alone where there's no conversation or no key.
export function useKept(key: string | undefined): [boolean, (open: boolean) => void] {
  const kept = useContext(ConversationKeptContext);
  const read = () => (key === undefined ? undefined : kept?.get(key)) ?? false;
  const [held, setHeld] = useState(() => ({ key, open: read() }));
  if (held.key !== key) setHeld({ key, open: read() });
  const set = useCallback(
    (open: boolean) => {
      if (key !== undefined) kept?.set(key, open);
      setHeld({ key, open });
    },
    [kept, key],
  );
  return [held.key === key ? held.open : read(), set];
}
