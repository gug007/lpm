import { useEffect } from "react";
import { useVoiceSample } from "../../hooks/useVoiceSample";
import { rowProps } from "../../settings-registry";
import type { SpeechVoice } from "../../speech";
import type { LocalVoiceId } from "../../tts/readAloudEngines";
import { SettingsRow } from "../SettingsRow";
import { SpeechVoicePicker } from "../speech/SpeechVoicePicker";
import { VoiceSampleButton } from "../speech/VoiceSampleButton";
import { LOCAL_VOICES } from "./localVoices";
import { useSettingsTarget } from "./settingsTarget";
import type { VoiceEngineStatus } from "./voiceEngine";

const WAITS: Record<VoiceEngineStatus, ((name: string) => string) | null> = {
  checking: (name) => `Looking for ${name}…`,
  installed: null,
  "not-installed": (name) => `Install ${name} to hear it`,
  installing: (name) => `${name} is being installed`,
  uninstalling: (name) => `${name} is being removed`,
};

// The voice a free engine reads in, with a sample to hear once it's installed.
export function LocalVoiceRow({
  engine,
  name,
  voices,
  picked,
  onPick,
}: {
  engine: LocalVoiceId;
  name: string;
  voices: SpeechVoice[];
  picked: string;
  onPick: (voice: string) => void;
}) {
  const { commands } = useSettingsTarget();
  const { useEngine, check } = LOCAL_VOICES[engine];
  const status = useEngine((state) => state.status.get(commands)) ?? "checking";
  const { sample, play, stop } = useVoiceSample((voice) => commands.speech.sample(engine, voice));

  useEffect(() => {
    void check(commands);
  }, [check, commands]);

  return (
    <SettingsRow {...rowProps("tts.voice")}>
      <div className="flex items-center gap-1.5">
        <VoiceSampleButton
          voice={picked}
          name={voices.find((voice) => voice.id === picked)?.name ?? picked}
          sample={sample}
          unavailable={WAITS[status]?.(name) ?? null}
          onPlay={play}
          onStop={stop}
        />
        <SpeechVoicePicker
          voices={voices}
          value={picked}
          onChange={(voice) => {
            stop();
            onPick(voice);
          }}
        />
      </div>
    </SettingsRow>
  );
}
