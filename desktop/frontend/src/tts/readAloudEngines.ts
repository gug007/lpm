import type { VoiceEngineStatus } from "../components/settings/voiceEngine";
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
import { DEFAULT_PHONON_VOICE } from "./phonon";

// The engines Read aloud can switch between in one click, as a reply's Read
// aloud card shows them: the voice each reads in, what it costs, and what's
// missing before it can read.

/** The free voices, which read on this computer once installed. */
export type LocalVoiceId = "kokoro" | "phonon";
export type ReadAloudEngineId = LocalVoiceId | SpeechProvider;

export type ReadAloudSettings = Pick<
  Settings,
  | "ttsEngine"
  | "ttsVoice"
  | "ttsPhononVoice"
  | "ttsOpenAiModel"
  | "ttsOpenAiVoice"
  | "ttsGoogleModel"
  | "ttsGoogleVoice"
  | "speechPriceUnit"
>;

export interface ReadAloudEngine {
  id: ReadAloudEngineId;
  name: string;
  /** Null until its models are known. */
  voice: string | null;
  price: string | null;
  /** What it needs before it can read, and the Settings row that gives it that. */
  blocked: { label: string; row: "tts.key" | "tts.kokoro" | "tts.phonon"; busy?: boolean } | null;
}

export const engineOf = (engine: string | undefined): ReadAloudEngineId =>
  engine === "phonon" || isCloudEngine(engine) ? engine : "kokoro";

/** The free voice Read aloud uses, or would without a cloud one. */
export const localVoiceOf = (engine: string | undefined): LocalVoiceId => (engine === "phonon" ? engine : "kokoro");

// The voice a cloud model reads in, as speech/choice.rs picks it. Google Cloud
// lists no voices of its own until Google is asked, so a saved one stands.
export function cloudVoice(model: SpeechModel, saved: string | undefined, fallback: string): string {
  const wanted = saved?.trim() || fallback;
  if (model.voices.length === 0) return wanted || model.defaultVoice;
  return keptVoice(model, model.voices, wanted || undefined);
}

function installBlocked(id: LocalVoiceId, status: VoiceEngineStatus | undefined): ReadAloudEngine["blocked"] {
  if (status === "not-installed") return { label: "Install", row: `tts.${id}` };
  if (status === "installing") return { label: "Installing…", row: `tts.${id}`, busy: true };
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
  local: Partial<Record<LocalVoiceId, VoiceEngineStatus>>,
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
      blocked: installBlocked("kokoro", local.kokoro),
    },
    {
      id: "phonon",
      name: "Phonon",
      voice: settings.ttsPhononVoice || DEFAULT_PHONON_VOICE,
      price: "Free",
      blocked: installBlocked("phonon", local.phonon),
    },
    cloud("openai", "OpenAI", settings.ttsOpenAiModel, settings.ttsOpenAiVoice, "alloy"),
    cloud("google", "Google", settings.ttsGoogleModel, settings.ttsGoogleVoice, ""),
  ];
}
