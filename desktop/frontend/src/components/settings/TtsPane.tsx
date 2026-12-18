import { chordLabel } from "../../keys";
import { DEFAULT_KOKORO_VOICE, KOKORO_VOICES } from "../../kokoroVoices";
import { MACHINE } from "../../machineWords";
import { isMac } from "../../platform";
import { rowProps } from "../../settings-registry";
import { isCloudEngine, type SpeechProvider } from "../../speech";
import { TTS_SPEEDS } from "../../tts/speeds";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { SettingsSelect } from "../SettingsSelect";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Toggle } from "../ui/Toggle";
import { KokoroEngineRow } from "./KokoroEngineRow";
import { TtsCloudRows } from "./TtsCloudRows";
import { useRowReach, useSettingsTarget } from "./settingsTarget";

const SPEEDS = TTS_SPEEDS.map((value) => ({
  value,
  label: `${Number.isInteger(value * 10) ? value.toFixed(1) : value.toFixed(2)}x`,
}));

type Engine = "kokoro" | SpeechProvider;

const ENGINES = [
  { value: "kokoro", label: "Kokoro" },
  { value: "openai", label: "OpenAI" },
  { value: "google", label: "Google" },
] as const;

export function TtsPane() {
  const { machine, settings, update } = useSettingsTarget();
  const shows = useRowReach();
  const enabled = settings.ttsEnabled ?? false;
  const engine: Engine = isCloudEngine(settings.ttsEngine) ? settings.ttsEngine : "kokoro";
  const kokoroWhere = machine.kind === "local" ? MACHINE.thisMachine : machine.name;
  const engineNote: Record<Engine, string> = {
    kokoro: `Free and private, on ${kokoroWhere}`,
    openai: "OpenAI's voices, billed to your OpenAI key",
    google: "Gemini and Google Cloud voices, billed to your Google key",
  };

  return (
    <SettingsSection>
      <SettingsRow
        {...rowProps("tts.enable", {
          description: enabled
            ? `${isMac ? "Cmd+Shift+L" : chordLabel({ key: "l", meta: true, shift: true })} to read selected text`
            : "Read terminal text and answers aloud",
        })}
      >
        <Toggle enabled={enabled} onChange={(v) => void update({ ttsEnabled: v })} />
      </SettingsRow>
      {enabled && (
        <>
          <SettingsRow {...rowProps("tts.engine", { description: engineNote[engine] })}>
            <SegmentedControl
              value={engine}
              options={ENGINES}
              onChange={(next) => void update({ ttsEngine: next })}
              ariaLabel="Engine"
            />
          </SettingsRow>
          {engine === "kokoro" ? (
            <SettingsRow {...rowProps("tts.voice")}>
              <SettingsSelect
                value={settings.ttsVoice ?? DEFAULT_KOKORO_VOICE}
                onChange={(e) => void update({ ttsVoice: e.target.value })}
                aria-label="Voice"
              >
                {KOKORO_VOICES.map((voice) => (
                  <option key={voice} value={voice}>
                    {voice}
                  </option>
                ))}
              </SettingsSelect>
            </SettingsRow>
          ) : (
            <TtsCloudRows provider={engine} />
          )}
          <SettingsRow {...rowProps("tts.speed")}>
            <SettingsSelect
              value={settings.ttsSpeed ?? 1.0}
              onChange={(e) => void update({ ttsSpeed: parseFloat(e.target.value) })}
              aria-label="Playback speed"
            >
              {SPEEDS.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SettingsSelect>
          </SettingsRow>
          {engine === "kokoro" && shows("tts.kokoro") && <KokoroEngineRow />}
        </>
      )}
    </SettingsSection>
  );
}
