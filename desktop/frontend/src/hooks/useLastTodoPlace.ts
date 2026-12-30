import { useSyncExternalStore } from "react";
import { lastTodoPlace, watchTodoChoices, type TodoPlace } from "../todoRunChoices";

// Where a to-do's Run starts it, following the place picked last.
export function useLastTodoPlace(): TodoPlace {
  return useSyncExternalStore(watchTodoChoices, lastTodoPlace);
}
