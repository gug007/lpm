import { useSyncExternalStore } from "react";
import { lastTodoAgent, watchTodoChoices } from "../todoRunChoices";

// The agent a to-do's Run starts, following the last one picked.
export function useLastTodoAgent(): string {
  return useSyncExternalStore(watchTodoChoices, lastTodoAgent);
}
