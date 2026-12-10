import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "../notifications/toast";

export interface VoiceSampleState {
  // Which voice is sounding, as the caller names it.
  voice: string;
  phase: "loading" | "playing";
}

// Plays a few seconds of a voice, which `load` turns into a URL to play ("" when
// there's nothing to hear, as in the demo). One at a time: a new one, or
// leaving the page, stops the last.
export function useVoiceSample(load: (voice: string) => Promise<string>): {
  sample: VoiceSampleState | null;
  play: (voice: string) => void;
  stop: () => void;
} {
  const [sample, setSample] = useState<VoiceSampleState | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  const stop = useCallback(() => {
    turn.current++;
    audio.current?.pause();
    audio.current = null;
    setSample(null);
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    (voice: string) => {
      stop();
      const mine = turn.current;
      setSample({ voice, phase: "loading" });
      loader
        .current(voice)
        .then((url: string) => {
          if (turn.current !== mine) return;
          if (!url) return stop();
          const el = new Audio(url);
          audio.current = el;
          el.onended = () => {
            if (audio.current === el) stop();
          };
          setSample({ voice, phase: "playing" });
          return el.play();
        })
        .catch((err: unknown) => {
          if (turn.current !== mine) return;
          stop();
          toast.error("Couldn't play the voice", { description: String(err) });
        });
    },
    [stop],
  );

  return { sample, play, stop };
}
