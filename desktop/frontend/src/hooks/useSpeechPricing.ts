import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { DEFAULT_LISTEN_HOURS, type SpeechPriceUnit } from "../speech";
import { saveSettings, useSettingsStore } from "../store/settings";

export interface SpeechPricing {
  unit: SpeechPriceUnit;
  // The hours of speech a month to estimate for, or null with no estimate.
  monthHours: number | null;
}

// Hours a slider is being dragged through: every price follows them, but they
// are saved only once it's let go, so a drag doesn't rewrite the settings file
// at each step.
const useDraft = create<{ hours: number | null }>(() => ({ hours: null }));

export function draftListenHours(hours: number) {
  useDraft.setState({ hours });
}

export async function saveListenHours(): Promise<void> {
  const { hours } = useDraft.getState();
  if (hours === null) return;
  try {
    await saveSettings({ speechListenHours: hours });
  } finally {
    if (useDraft.getState().hours === hours) useDraft.setState({ hours: null });
  }
}

export function useSpeechPriceUnit(): SpeechPriceUnit {
  return useSettingsStore((s) => s.speechPriceUnit ?? "minute");
}

export function useSpeechPricing(): SpeechPricing {
  const draft = useDraft((s) => s.hours);
  const { unit, estimate, hours } = useSettingsStore(
    useShallow((s) => ({
      unit: s.speechPriceUnit ?? "minute",
      estimate: s.speechMonthEstimate === true,
      hours: s.speechListenHours ?? DEFAULT_LISTEN_HOURS,
    })),
  );
  return { unit, monthHours: estimate ? (draft ?? hours) : null };
}
