import { createContext, useContext, useLayoutEffect } from "react";
import { createStore, type StoreApi } from "zustand/vanilla";

/** The next steps a reply's Markdown finds it ends on, held where only their buttons read them: the reply isn't drawn again for them. */
export type NextStepsFound = StoreApi<string[]>;

export const createNextStepsFound = (): NextStepsFound => createStore<string[]>(() => []);

export const NextStepsContext = createContext<NextStepsFound | null>(null);

export function useNextStep(step: string): void {
  const found = useContext(NextStepsContext);
  useLayoutEffect(() => {
    if (!found) return;
    found.setState((steps) => [...steps, step], true);
    return () => found.setState((steps) => steps.filter((other) => other !== step), true);
  }, [found, step]);
}
