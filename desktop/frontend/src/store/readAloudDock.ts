import { useEffect } from "react";
import { create } from "zustand";
import { useTTSStore } from "./tts";

// How many composers are showing the reading's player. While one is, the
// footer's player stays away, so the reading isn't shown twice.
export const useReadAloudDock = create<{ docks: number }>(() => ({ docks: 0 }));

export function useDockReadAloud(docked: boolean): void {
  useEffect(() => {
    if (!docked) return;
    useReadAloudDock.setState((s) => ({ docks: s.docks + 1 }));
    return () => useReadAloudDock.setState((s) => ({ docks: s.docks - 1 }));
  }, [docked]);
}

/** Whether the footer shows the reading's player: something is read and no composer has it. */
export function useFooterReadAloud(): boolean {
  const reading = useTTSStore((s) => s.status !== "idle");
  const docked = useReadAloudDock((s) => s.docks > 0);
  return reading && !docked;
}
