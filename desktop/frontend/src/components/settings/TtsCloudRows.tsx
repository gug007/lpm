import { useSpeechKeys } from "../../hooks/useSpeechKeys";
import { useSpeechModels } from "../../hooks/useSpeechModels";
import { forgetSpeechVoices } from "../../hooks/useSpeechVoices";
import { keyRemovalText } from "../../keyUses";
import { MACHINE } from "../../machineWords";
import { modelFor, modelsOf, type SpeechProvider } from "../../speech";
import { CloudVoiceRows } from "../speech/CloudVoiceRows";
import { SpeechKeyRow } from "../speech/SpeechKeyRow";
import { SettingsRow } from "../SettingsRow";
import { useRowReach, useSettingsTarget } from "./settingsTarget";

// Read aloud's cloud voice on the machine Settings shows: its model, voice and
// key. The key is the one Images & speech saves, so either page can add it.
export function TtsCloudRows({ provider }: { provider: SpeechProvider }) {
  const { machine, settings, update, commands } = useSettingsTarget();
  const shows = useRowReach();
  const models = useSpeechModels(commands.speech);
  const { keys, reload } = useSpeechKeys(commands.generate);
  const name = machine.kind === "local" ? MACHINE.thisMachine : machine.name;
  const where = `on ${name}`;
  const openai = provider === "openai";
  const model = models ? modelFor(models, provider, openai ? settings.ttsOpenAiModel : settings.ttsGoogleModel) : null;

  if (!models) return null;
  if (!model) {
    return (
      <SettingsRow label="Model" description={`Update lpm ${where} to read with ${openai ? "OpenAI" : "Google"}`}>
        <span />
      </SettingsRow>
    );
  }
  const afterKey = <T,>(outcome: T): T => {
    forgetSpeechVoices(commands.speech, model.key);
    reload();
    return outcome;
  };
  const saved = keys ? keys[model.key] : null;

  return (
    <CloudVoiceRows
      commands={commands.speech}
      models={modelsOf(models, provider)}
      model={model}
      // Read aloud's OpenAI voice was alloy before there was a choice of model.
      voice={openai ? (settings.ttsOpenAiVoice ?? "alloy") : settings.ttsGoogleVoice}
      keySaved={saved}
      onChange={({ model: id, voice }) =>
        void update(openai ? { ttsOpenAiModel: id, ttsOpenAiVoice: voice } : { ttsGoogleModel: id, ttsGoogleVoice: voice })
      }
      modelsAs="table"
      ids={{ model: "tts.model", language: "tts.language", voice: "tts.cloudVoice" }}
      keyRow={
        shows("tts.key") && (
          <SpeechKeyRow
            key={model.key}
            id="tts.key"
            keyId={model.key}
            keyLabel={model.keyLabel}
            saved={saved}
            where={where}
            scope="Shared with Images & speech"
            onSave={(key) => commands.generate.setKey(model.key, key).then(afterKey)}
            onClear={() => commands.generate.clearKey(model.key).then(afterKey)}
            removal={keyRemovalText(model.key, name)}
          />
        )
      }
    />
  );
}
