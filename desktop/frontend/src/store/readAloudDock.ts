import { useEffect } from "react";
import { create } from "zustand";
import { isFileSource } from "../tts/fileReading";
import { useTTSStore } from "./tts";
import { useVoiceOffer } from "./voiceOffer";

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

/** What the chat's players show: the reading's player, or the offer of a voice
 *  when there's none to read with. A file's are in the file viewer. */
export function useChatReadAloud(): "player" | "offer" | null {
  const reading = useTTSStore((s) => s.status !== "idle" && !isFileSource(s.source));
  const offered = useVoiceOffer((s) => s.pending !== null && !isFileSource(s.pending.source));
  return reading ? "player" : offered ? "offer" : null;
}

/** What the footer shows while no composer does. */
export function useFooterReadAloud(): "player" | "offer" | null {
  const shown = useChatReadAloud();
  const docked = useReadAloudDock((s) => s.docks > 0);
  return docked ? null : shown;
}
