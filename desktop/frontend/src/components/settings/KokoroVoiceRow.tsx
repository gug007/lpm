import { useEffect } from "react";
import { useVoiceSample } from "../../hooks/useVoiceSample";
import { DEFAULT_KOKORO_VOICE, kokoroVoices } from "../../kokoroVoices";
import { rowProps } from "../../settings-registry";
import { SettingsRow } from "../SettingsRow";
import { SpeechVoicePicker } from "../speech/SpeechVoicePicker";
import { VoiceSampleButton } from "../speech/VoiceSampleButton";
import { checkKokoro, useKokoroEngines, type KokoroStatus } from "./kokoroEngine";
import { useSettingsTarget } from "./settingsTarget";

const WAITS: Record<KokoroStatus, string | null> = {
  checking: "Looking for Kokoro…",
  installed: null,
  "not-installed": "Install Kokoro to hear it",
  installing: "Kokoro is being installed",
  uninstalling: "Kokoro is being removed",
};

export function KokoroVoiceRow() {
  const { commands, settings, update } = useSettingsTarget();
  const status = useKokoroEngines((state) => state.status.get(commands)) ?? "checking";
  const { sample, play, stop } = useVoiceSample((voice) => commands.speech.sample("kokoro", voice));
  const picked = settings.ttsVoice || DEFAULT_KOKORO_VOICE;
  const voices = kokoroVoices(picked);

  useEffect(() => {
    void checkKokoro(commands);
  }, [commands]);

  return (
    <SettingsRow {...rowProps("tts.voice")}>
      <div className="flex items-center gap-1.5">
        <VoiceSampleButton
          voice={picked}
          name={voices.find((voice) => voice.id === picked)?.name ?? picked}
          sample={sample}
          unavailable={WAITS[status]}
          onPlay={play}
          onStop={stop}
        />
        <SpeechVoicePicker
          voices={voices}
          value={picked}
          onChange={(voice) => {
            stop();
            void update({ ttsVoice: voice });
          }}
        />
      </div>
    </SettingsRow>
  );
}
