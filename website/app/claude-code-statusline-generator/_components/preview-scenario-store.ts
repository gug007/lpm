import { useSyncExternalStore } from "react";
import { DEFAULT_SCENARIO, type ScenarioId } from "./preview-scenarios";

let current: ScenarioId = DEFAULT_SCENARIO;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function setScenario(id: ScenarioId) {
  if (id === current) return;
  current = id;
  listeners.forEach((listener) => listener());
}

export const useScenario = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => DEFAULT_SCENARIO,
  );
