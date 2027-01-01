import { DEFAULT_KOKORO_VOICE, kokoroVoices } from "../../kokoroVoices";
import { LocalVoiceRow } from "./LocalVoiceRow";
import { useSettingsTarget } from "./settingsTarget";

export function KokoroVoiceRow() {
  const { settings, update } = useSettingsTarget();
  const picked = settings.ttsVoice || DEFAULT_KOKORO_VOICE;
  return (
    <LocalVoiceRow
      engine="kokoro"
      name="Kokoro"
      voices={kokoroVoices(picked)}
      picked={picked}
      onPick={(voice) => void update({ ttsVoice: voice })}
    />
  );
}
