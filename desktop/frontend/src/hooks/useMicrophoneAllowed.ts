import { useEffect } from "react";
import { VoiceToTextMicrophoneAllowed } from "../../bridge/commands";
import { MICROPHONE_DENIED, useDictationStore } from "../store/dictation";

// A take macOS kept the microphone from starts by itself once you're back in lpm
// with it allowed.
export function useMicrophoneAllowed() {
  const denied = useDictationStore((s) => s.error?.code === MICROPHONE_DENIED);
  useEffect(() => {
    if (!denied) return;
    let asking = false;
    const look = async () => {
      if (asking) return;
      asking = true;
      const allowed = await VoiceToTextMicrophoneAllowed().catch(() => false);
      asking = false;
      const { error, retry } = useDictationStore.getState();
      if (allowed && error?.code === MICROPHONE_DENIED) retry();
    };
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [denied]);
}
