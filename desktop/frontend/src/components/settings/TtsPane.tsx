import { chordLabel } from "../../keys";
import { MACHINE } from "../../machineWords";
import { isMac } from "../../platform";
import { rowProps } from "../../settings-registry";
import { isCloudEngine } from "../../speech";
import { KOKORO_DOWNLOAD } from "../../tts/kokoroSize";
import { PHONON_DOWNLOAD } from "../../tts/phonon";
import { engineOf, type ReadAloudEngineId } from "../../tts/readAloudEngines";
import { TTS_SPEEDS } from "../../tts/speeds";
import { SettingsRow } from "../SettingsRow";
import { SettingsSection } from "../SettingsSection";
import { SettingsSelect } from "../SettingsSelect";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Toggle } from "../ui/Toggle";
import { KokoroVoiceRow } from "./KokoroVoiceRow";
import { kokoroEngine, phononEngine } from "./localVoices";
import { PhononVoiceRow } from "./PhononVoiceRow";
import { TtsCloudRows } from "./TtsCloudRows";
import { useRowReach, useSettingsTarget } from "./settingsTarget";
import { usePhononVoices } from "./usePhononVoices";
import { VoiceEngineRow } from "./VoiceEngineRow";

const SPEEDS = TTS_SPEEDS.map((value) => ({
  value,
  label: `${Number.isInteger(value * 10) ? value.toFixed(1) : value.toFixed(2)}x`,
}));

export function TtsPane() {
  const { machine, settings, update, commands } = useSettingsTarget();
  const phononVoices = usePhononVoices(commands);
  const shows = useRowReach();
  const enabled = settings.ttsEnabled ?? false;
  const engine = engineOf(settings.ttsEngine);
  const where = machine.kind === "local" ? MACHINE.thisMachine : machine.name;
  const engineNote: Record<ReadAloudEngineId, string> = {
    kokoro: `Free and private, on ${where}, in English`,
    phonon: `Free and private, on ${where}, in English. Starts sooner than Kokoro`,
    openai: "OpenAI's voices, billed to your OpenAI key",
    google: "Gemini and Google Cloud voices, billed to your Google key",
  };

  const phononMissing = phononVoices?.length === 0;
  const engines = [
    { value: "kokoro", label: "Kokoro" },
    {
      value: "phonon",
      label: "Phonon",
      disabled: phononMissing,
      tooltip: phononMissing ? `Update lpm on ${where} to read with Phonon` : undefined,
    },
    { value: "openai", label: "OpenAI" },
    { value: "google", label: "Google" },
  ] as const;

  return (
    <SettingsSection>
      <SettingsRow
        {...rowProps("tts.enable", {
          description: enabled
            ? `${isMac ? "Cmd+Shift+L" : chordLabel({ key: "l", meta: true, shift: true })} to read what you select, a chat's last reply or an open Markdown file`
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
              options={engines}
              onChange={(next) => void update({ ttsEngine: next })}
              ariaLabel="Engine"
              className="flex-wrap"
            />
          </SettingsRow>
          {engine === "kokoro" && <KokoroVoiceRow />}
          {engine === "phonon" && phononVoices && <PhononVoiceRow voices={phononVoices} />}
          {isCloudEngine(engine) && <TtsCloudRows provider={engine} />}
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
          {engine === "kokoro" && shows("tts.kokoro") && (
            <VoiceEngineRow
              id="tts.kokoro"
              label="Kokoro Engine"
              download={machine.kind === "local" ? KOKORO_DOWNLOAD : undefined}
              engine={kokoroEngine}
            />
          )}
          {engine === "phonon" && shows("tts.phonon") && (
            <VoiceEngineRow id="tts.phonon" label="Phonon Engine" download={PHONON_DOWNLOAD} engine={phononEngine} />
          )}
        </>
      )}
    </SettingsSection>
  );
}
