import { useEffect } from "react";
import { create } from "zustand";

// How many composers are showing the reading's player. While one is, the
// floating player stays away, so it never sits over an input.
export const useReadAloudDock = create<{ docks: number }>(() => ({ docks: 0 }));

export function useDockReadAloud(docked: boolean): void {
  useEffect(() => {
    if (!docked) return;
    useReadAloudDock.setState((s) => ({ docks: s.docks + 1 }));
    return () => useReadAloudDock.setState((s) => ({ docks: s.docks - 1 }));
  }, [docked]);
}
