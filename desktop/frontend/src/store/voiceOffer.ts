import { useEffect } from "react";
import { create } from "zustand";
import type { SpokenText } from "../tts/speechParts";
import type { ReadingOrigin } from "./tts";

/** A reading the free voice picked couldn't start, since it isn't installed. */
export interface PendingReading {
  spoken: SpokenText;
  source: string | null;
  origin: ReadingOrigin | null;
  /** Where in its text it was to start. */
  from: number;
}

interface VoiceOfferState {
  pending: PendingReading | null;
  /** It starts by itself once the voice is there. */
  wanted: boolean;
  /** Places on screen the offer can show: a composer in front, or a footer. */
  places: number;
}

export const useVoiceOffer = create<VoiceOfferState>(() => ({ pending: null, wanted: false, places: 0 }));

export const closeVoiceOffer = () => useVoiceOffer.setState({ pending: null, wanted: false });

/** Counts the caller as a place that shows the offer while `on`. */
export function useVoiceOfferPlace(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    useVoiceOffer.setState((s) => ({ places: s.places + 1 }));
    return () => useVoiceOffer.setState((s) => ({ places: s.places - 1 }));
  }, [on]);
}
