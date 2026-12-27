import { useVoiceSample } from "../../hooks/useVoiceSample";
import { KOKORO_VOICES, kokoroVoiceName, kokoroVoiceShortName } from "../../kokoroVoices";
import { MACHINE } from "../../machineWords";
import { videoSample } from "../../videoVoice";
import { SettingsRow } from "../SettingsRow";
import { SettingsSelect } from "../SettingsSelect";
import { VoiceSampleButton } from "../speech/VoiceSampleButton";

// The local narrator's voice, listed by name and accent, with a sample to hear
// it: one of Kokoro's, on this computer.
export function VideoVoiceRow({
  value,
  onChange,
  sampleUnavailable,
}: {
  value: string;
  onChange: (voice: string) => void;
  sampleUnavailable: string | null;
}) {
  const { sample, play, stop } = useVoiceSample(videoSample);
  const options = KOKORO_VOICES.includes(value) ? KOKORO_VOICES : [value, ...KOKORO_VOICES];

  return (
    <SettingsRow label="Voice" description={`Kokoro, on ${MACHINE.thisMachine} · English`}>
      <div className="flex items-center gap-1.5">
        <VoiceSampleButton
          voice={`local/${value}`}
          name={kokoroVoiceShortName(value)}
          sample={sample}
          unavailable={sampleUnavailable}
          onPlay={play}
          onStop={stop}
        />
        <SettingsSelect
          value={value}
          onChange={(e) => {
            stop();
            onChange(e.target.value);
          }}
          aria-label="Voice"
        >
          {options.map((voice) => (
            <option key={voice} value={voice}>
              {kokoroVoiceName(voice)}
            </option>
          ))}
        </SettingsSelect>
      </div>
    </SettingsRow>
  );
}
