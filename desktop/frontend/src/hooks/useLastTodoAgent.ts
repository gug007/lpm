import { useSyncExternalStore } from "react";
import { lastTodoAgent, watchTodoAgent } from "../todoRun";

// The agent a to-do's Run starts, following the last one picked.
export function useLastTodoAgent(): string {
  return useSyncExternalStore(watchTodoAgent, lastTodoAgent);
}
