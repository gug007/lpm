import { useEffect, useReducer } from "react";
import { timeoutAt } from "../timeoutAt";

/** Renders again once, when `at` passes. */
export function useRenderAt(at: number | null): void {
  const [, render] = useReducer((n: number) => n + 1, 0);
  useEffect(() => (at === null ? undefined : timeoutAt(at, render)), [at]);
}
