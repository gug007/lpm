import type { SpeechVoice } from "../../speech";
import { DEFAULT_PHONON_VOICE } from "../../tts/phonon";
import { LocalVoiceRow } from "./LocalVoiceRow";
import { useSettingsTarget } from "./settingsTarget";

export function PhononVoiceRow({ voices }: { voices: SpeechVoice[] }) {
  const { settings, update } = useSettingsTarget();
  return (
    <LocalVoiceRow
      engine="phonon"
      name="Phonon"
      voices={voices}
      picked={settings.ttsPhononVoice || DEFAULT_PHONON_VOICE}
      onPick={(voice) => void update({ ttsPhononVoice: voice })}
    />
  );
}
