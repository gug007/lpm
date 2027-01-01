import type { SpeechModel, SpeechVoice } from "../../speech";
import type { CommandMap } from "../backend";

// The cloud voices as speech/catalog.rs lists them. Google Cloud's voices are
// a sample of what Google returns, and nothing is ever spoken: a sample is "".

const voice = (id: string, note = ""): SpeechVoice => ({ id, name: id, note, language: null });

const SPEECH = ["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse"];
const CLASSIC = ["alloy", "ash", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer"];
const REALTIME = ["marin", "cedar", "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse"];
const RECOMMENDED = new Set(["marin", "cedar"]);
const openaiVoices = (ids: string[]) => ids.map((id) => voice(id, RECOMMENDED.has(id) ? "recommended" : ""));

const GEMINI: [string, string][] = [
  ["Kore", "Firm"], ["Puck", "Upbeat"], ["Charon", "Informative"], ["Zephyr", "Bright"], ["Fenrir", "Excitable"],
  ["Leda", "Youthful"], ["Orus", "Firm"], ["Aoede", "Breezy"], ["Callirrhoe", "Easy-going"], ["Autonoe", "Bright"],
  ["Enceladus", "Breathy"], ["Iapetus", "Clear"], ["Umbriel", "Easy-going"], ["Algieba", "Smooth"], ["Despina", "Smooth"],
  ["Erinome", "Clear"], ["Algenib", "Gravelly"], ["Rasalgethi", "Informative"], ["Laomedeia", "Upbeat"], ["Achernar", "Soft"],
  ["Alnilam", "Firm"], ["Schedar", "Even"], ["Gacrux", "Mature"], ["Pulcherrima", "Forward"], ["Achird", "Friendly"],
  ["Zubenelgenubi", "Casual"], ["Vindemiatrix", "Gentle"], ["Sadachbia", "Lively"], ["Sadaltager", "Knowledgeable"], ["Sulafat", "Warm"],
];
const geminiVoices = GEMINI.map(([id, note]) => voice(id, note));

type Base = Omit<SpeechModel, "isDefault" | "retires" | "replacedBy"> & Partial<SpeechModel>;
const model = (m: Base): SpeechModel => ({ retires: null, replacedBy: null, isDefault: false, ...m });
const openai = { provider: "openai" as const, key: "openai" as const, keyLabel: "OpenAI" };
const gemini = { provider: "google" as const, family: "Gemini" as const, key: "gemini" as const, keyLabel: "Google Gemini" };
const retiring = { retires: "2027-01-06", replacedBy: "gpt-realtime-2.1-mini" };

// [id, label, family in the voice name, blurb, ¢ a minute, default voice]
const CLOUD: [string, string, string, string, number, string][] = [
  ["google-chirp3-hd", "Chirp 3: HD", "Chirp3-HD", "Conversational, in dozens of languages", 2.7, "en-US-Chirp3-HD-Kore"],
  ["google-studio", "Studio", "Studio", "Made for narration", 14.4, "en-US-Studio-O"],
  ["google-neural2", "Neural2", "Neural2", "Natural and low-cost", 1.4, "en-US-Neural2-F"],
  ["google-wavenet", "WaveNet", "Wavenet", "Clear, lowest cost of the natural voices", 0.4, "en-US-Wavenet-F"],
  ["google-standard", "Standard", "Standard", "Basic, lowest cost", 0.4, "en-US-Standard-F"],
  ["google-chirp-hd", "Chirp HD", "Chirp-HD", "Earlier conversational voices", 2.7, "en-US-Chirp-HD-F"],
  ["google-polyglot", "Polyglot", "Polyglot", "One voice across languages", 1.4, "en-US-Polyglot-1"],
];

const MODELS: SpeechModel[] = [
  model({ ...openai, id: "gpt-realtime-2.1-mini", label: "GPT Realtime 2.1 mini", family: "Realtime", blurb: "Natural and low-cost, for everyday reading", centsPerMinute: 2.5, voices: openaiVoices(REALTIME), defaultVoice: "marin" }),
  model({ ...openai, id: "gpt-realtime-2.1", label: "GPT Realtime 2.1", family: "Realtime", blurb: "OpenAI's most expressive voice", centsPerMinute: 8, voices: openaiVoices(REALTIME), defaultVoice: "marin" }),
  model({ ...openai, ...retiring, id: "gpt-4o-mini-tts", label: "GPT-4o mini TTS", family: "Speech", blurb: "Steerable, natural voices", centsPerMinute: 1.5, voices: openaiVoices(SPEECH), defaultVoice: "marin", isDefault: true }),
  model({ ...openai, ...retiring, id: "tts-1-hd", label: "TTS-1 HD", family: "Speech", blurb: "Classic voices, higher quality", centsPerMinute: 2.7, voices: openaiVoices(CLASSIC), defaultVoice: "alloy" }),
  model({ ...openai, ...retiring, id: "tts-1", label: "TTS-1", family: "Speech", blurb: "Classic voices, fastest", centsPerMinute: 1.4, voices: openaiVoices(CLASSIC), defaultVoice: "alloy" }),
  model({ ...gemini, id: "gemini-3.8-flash-tts", label: "Gemini 3.8 Flash TTS", blurb: "Google's most natural voices", centsPerMinute: 2.7, voices: geminiVoices, defaultVoice: "Kore", isDefault: true }),
  model({ ...gemini, id: "gemini-3.8-flash-lite-tts", label: "Gemini 3.8 Flash-Lite TTS", blurb: "Fast and low-cost Gemini voices", centsPerMinute: 1.8, voices: geminiVoices, defaultVoice: "Kore" }),
  model({ ...gemini, id: "gemini-3.1-flash-tts-preview", label: "Gemini 3.1 Flash TTS (preview)", blurb: "Earlier Gemini preview", centsPerMinute: 3, voices: geminiVoices, defaultVoice: "Kore" }),
  ...CLOUD.map(([id, label, , blurb, centsPerMinute, defaultVoice]) =>
    model({ id, label, provider: "google", family: "Google Cloud", blurb, centsPerMinute, key: "google-cloud", keyLabel: "Google Cloud", voices: [], defaultVoice }),
  ),
];

const LANGUAGES = ["en-US", "en-GB", "de-DE", "es-ES", "fr-FR", "ja-JP"];
const NAMES: Record<string, string[]> = {
  "Chirp3-HD": ["Kore", "Puck", "Charon", "Aoede", "Leda", "Orus"],
  Polyglot: ["1"],
};

function cloudVoices(family: string): SpeechVoice[] {
  const names = NAMES[family] ?? ["A", "B", "C", "D", "F", "O"];
  return LANGUAGES.flatMap((language) =>
    names.map((name, i) => ({
      id: `${language}-${family}-${name}`,
      name,
      note: family === "Chirp3-HD" ? "" : i % 2 ? "MALE" : "FEMALE",
      language,
    })),
  );
}

const PHONON: [string, string][] = [
  ["Everly", "American female"],
  ["Harper", "American female"],
  ["Preston", "American male"],
  ["Maeve", "British female"],
  ["Hugh", "British male"],
];

function voicesOf(id: unknown): SpeechVoice[] {
  if (id === "phonon") return PHONON.map(([name, note]) => ({ id: name, name, note, language: null }));
  const cloud = CLOUD.find(([m]) => m === id);
  if (cloud) return cloudVoices(cloud[2]);
  return MODELS.find((m) => m.id === id)?.voices ?? [];
}

// Videos' own keys, which the sample Mac doesn't have yet.
const videoKeys: Record<string, boolean> = { openai: false, gemini: false, "google-cloud": false };

export const speechCommands: CommandMap = {
  video_settings_info: () => ({ keys: { ...videoKeys }, videosDir: null }),
  video_set_key: ({ provider }) => {
    if (typeof provider === "string" && provider in videoKeys) videoKeys[provider] = true;
    return { checked: true };
  },
  video_clear_key: ({ provider }) => {
    if (typeof provider === "string" && provider in videoKeys) videoKeys[provider] = false;
    return null;
  },
  speech_models: () => MODELS,
  speech_voices: ({ model }) => voicesOf(model),
  video_voices: ({ model }) => voicesOf(model),
  speech_sample: () => "",
  speech_speak: () => "",
};
