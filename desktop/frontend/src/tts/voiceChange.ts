import { LOCAL_COMMANDS } from "../components/settings/machineCommands";
import { openReadAloudSettings } from "../components/settings/openReadAloudSettings";
import { speechModels } from "../hooks/useSpeechModels";
import { toast } from "../notifications/toast";
import {
  isCloudEngine,
  keptVoice,
  modelFor,
  pricePer,
  PROVIDER_NAME,
  shortDate,
  voiceLabel,
  type SpeechModel,
} from "../speech";
import { getSettings, type Settings } from "../store/settings";
import { useTTSStore } from "../store/tts";
import { cloudVoice } from "./readAloudEngines";

// The models whose end the reader has been told about.
const TOLD = "lpm:voice-change-told:v1";
// Kept here too, for when nothing can be saved.
const toldHere = new Set<string>();

type VoiceSettings = Pick<
  Settings,
  "ttsEngine" | "ttsOpenAiModel" | "ttsOpenAiVoice" | "ttsGoogleModel" | "ttsGoogleVoice" | "speechPriceUnit"
>;

/** What changes, and when, for a reader whose voice's model is about to stop working. */
export function voiceChange(settings: VoiceSettings, models: SpeechModel[]) {
  const engine = settings.ttsEngine;
  if (!isCloudEngine(engine)) return null;
  const openai = engine === "openai";
  const model = modelFor(models, engine, openai ? settings.ttsOpenAiModel : settings.ttsGoogleModel);
  const next = models.find((m) => m.id === model?.replacedBy);
  if (!model?.retires || !next) return null;
  const voice = cloudVoice(model, openai ? settings.ttsOpenAiVoice : settings.ttsGoogleVoice, openai ? "alloy" : "");
  const kept = keptVoice(next, next.voices, voice);
  const other = kept === voice ? "" : ` ${voiceLabel(voice)} becomes ${voiceLabel(kept)}.`;
  const price = (m: SpeechModel) => pricePer(m.centsPerMinute, settings.speechPriceUnit);
  return {
    model: model.id,
    title: `Your reading voice changes on ${shortDate(model.retires)}`,
    description: `${PROVIDER_NAME[engine]} is ending ${model.label}. ${next.label} takes over, at ${price(next)} instead of ${price(model)}.${other}`,
  };
}

function told(): string[] {
  try {
    return window.localStorage.getItem(TOLD)?.split(" ") ?? [];
  } catch {
    return [];
  }
}

function remember(model: string): void {
  toldHere.add(model);
  try {
    window.localStorage.setItem(TOLD, [...new Set([...told(), model])].join(" "));
  } catch {
    /* told again once lpm starts again */
  }
}

async function tell() {
  const change = voiceChange(getSettings(), await speechModels(LOCAL_COMMANDS.speech));
  if (!change || toldHere.has(change.model) || told().includes(change.model)) return;
  remember(change.model);
  toast.warning(change.title, {
    id: "voice-change",
    description: change.description,
    action: { label: "Choose a voice", onClick: () => openReadAloudSettings("tts.model") },
  });
}

/** Tells once, as a reading starts, that its voice is about to change. */
export function watchVoiceChange(): void {
  useTTSStore.subscribe((s, prev) => {
    if (s.status === "loading" && prev.status === "idle" && isCloudEngine(getSettings().ttsEngine)) void tell().catch(() => {});
  });
}
