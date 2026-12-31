import { LOCAL_COMMANDS } from "../components/settings/machineCommands";
import { modelFor, type SpeechProvider } from "../speech";
import { useSettingsStore } from "../store/settings";
import { readingCost } from "../tts/voiceOffer";
import { useSpeechKeys } from "./useSpeechKeys";
import { useSpeechModels } from "./useSpeechModels";

export interface CloudVoiceOffer {
  engine: SpeechProvider;
  name: string;
  /** What reading the waiting text with it costs. */
  cost: string;
}

/** The cloud voice that could read `chars` characters now: the first whose key is saved. */
export function useCloudVoiceOffer(chars: number): CloudVoiceOffer | null {
  const models = useSpeechModels(LOCAL_COMMANDS.speech);
  const { keys } = useSpeechKeys(LOCAL_COMMANDS.generate);
  const openai = useSettingsStore((s) => s.ttsOpenAiModel);
  const google = useSettingsStore((s) => s.ttsGoogleModel);
  if (!models || !keys) return null;
  for (const [engine, name, picked] of [
    ["openai", "OpenAI", openai],
    ["google", "Google", google],
  ] as const) {
    const model = modelFor(models, engine, picked);
    if (model && keys[model.key]) return { engine, name, cost: readingCost(model, chars) };
  }
  return null;
}
