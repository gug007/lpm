import type { KokoroStatus } from "../components/settings/kokoroEngine";
import type { GenerateKeys } from "../generate";
import { DEFAULT_KOKORO_VOICE, kokoroVoiceShortName } from "../kokoroVoices";
import {
  isCloudEngine,
  keptVoice,
  modelFor,
  speechPrice,
  voiceLabel,
  type SpeechModel,
  type SpeechPriceUnit,
  type SpeechProvider,
} from "../speech";
import type { Settings } from "../store/settings";

// The engines Read aloud can switch between in one click, as a reply's Read
// aloud card shows them: the voice each reads in, what it costs, and what's
// missing before it can read.

export type ReadAloudEngineId = "kokoro" | SpeechProvider;

export type ReadAloudSettings = Pick<
  Settings,
  "ttsEngine" | "ttsVoice" | "ttsOpenAiModel" | "ttsOpenAiVoice" | "ttsGoogleModel" | "ttsGoogleVoice" | "speechPriceUnit"
>;

export interface ReadAloudEngine {
  id: ReadAloudEngineId;
  name: string;
  /** Null until its models are known. */
  voice: string | null;
  price: string | null;
  /** What it needs before it can read, and the Settings row that gives it that. */
  blocked: { label: string; row: "tts.key" | "tts.kokoro"; busy?: boolean } | null;
}

export const engineOf = (engine: string | undefined): ReadAloudEngineId => (isCloudEngine(engine) ? engine : "kokoro");

// The voice a cloud model reads in, as speech/choice.rs picks it. Google Cloud
// lists no voices of its own until Google is asked, so a saved one stands.
function cloudVoice(model: SpeechModel, saved: string | undefined, fallback: string): string {
  const wanted = saved?.trim() || fallback;
  if (model.voices.length === 0) return wanted || model.defaultVoice;
  return keptVoice(model, model.voices, wanted || undefined);
}

function kokoroBlocked(status: KokoroStatus | undefined): ReadAloudEngine["blocked"] {
  if (status === "not-installed") return { label: "Install", row: "tts.kokoro" };
  if (status === "installing") return { label: "Installing…", row: "tts.kokoro", busy: true };
  return null;
}

// "$0.025/min", "$1.50/h": a row's price, without Settings' "≈".
function shortPrice(centsPerMinute: number, unit: SpeechPriceUnit): string {
  return `${speechPrice(centsPerMinute, unit).replace("≈\u00a0", "")}${unit === "hour" ? "/h" : "/min"}`;
}

export function readAloudEngines(
  settings: ReadAloudSettings,
  models: SpeechModel[] | null,
  keys: GenerateKeys | null,
  kokoro: KokoroStatus | undefined,
): ReadAloudEngine[] {
  const unit = settings.speechPriceUnit ?? "minute";
  const cloud = (
    id: SpeechProvider,
    name: string,
    modelId: string | undefined,
    saved: string | undefined,
    // Read aloud's OpenAI voice was alloy before there was a choice of model.
    fallback: string,
  ): ReadAloudEngine => {
    const model = models ? modelFor(models, id, modelId) : null;
    if (!model) return { id, name, voice: null, price: null, blocked: null };
    return {
      id,
      name,
      voice: voiceLabel(cloudVoice(model, saved, fallback)),
      price: shortPrice(model.centsPerMinute, unit),
      blocked: keys && !keys[model.key] ? { label: "Add key", row: "tts.key" } : null,
    };
  };
  return [
    {
      id: "kokoro",
      name: "Kokoro",
      voice: kokoroVoiceShortName(settings.ttsVoice || DEFAULT_KOKORO_VOICE),
      price: "Free",
      blocked: kokoroBlocked(kokoro),
    },
    cloud("openai", "OpenAI", settings.ttsOpenAiModel, settings.ttsOpenAiVoice, "alloy"),
    cloud("google", "Google", settings.ttsGoogleModel, settings.ttsGoogleVoice, ""),
  ];
}
