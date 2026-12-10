import type { GenerateKeys } from "../../generate";
import { useSpeechModels } from "../../hooks/useSpeechModels";
import { modelFor } from "../../speech";
import { CloudVoiceRows } from "../speech/CloudVoiceRows";
import { useSettingsTarget } from "./settingsTarget";

// The speech model and voice `lpm generate speech` uses when the agent names
// neither: any of OpenAI's or Google's, billed to the key above it.
export function GenerateSpeechRows({ keys }: { keys: GenerateKeys | null }) {
  const { settings, update, commands } = useSettingsTarget();
  const models = useSpeechModels(commands.speech);
  const model = models
    ? (models.find((m) => m.id === settings.generateSpeechModel) ?? modelFor(models, "openai"))
    : null;

  if (!models || !model) return null;
  return (
    <CloudVoiceRows
      commands={commands.speech}
      models={models}
      model={model}
      voice={settings.generateVoice}
      keySaved={keys ? keys[model.key] : null}
      onChange={({ model: id, voice }) => void update({ generateSpeechModel: id, generateVoice: voice })}
      modelLabel="Speech model"
      modelsAs="table"
      ids={{ model: "generate.speechModel", voice: "generate.voice" }}
    />
  );
}
