// Cloud voices as Settings shows them: OpenAI's and Google's speech models
// (speech/catalog.rs), what a minute costs, when one stops working, and which
// voice to keep when the model or language changes.

export type SpeechProvider = "openai" | "google";
export type SpeechKeyId = "openai" | "gemini" | "google-cloud";
export type SpeechFamily = "Realtime" | "Speech" | "Gemini" | "Google Cloud";

export interface SpeechVoice {
  id: string;
  name: string;
  // How it sounds, that it's recommended, or (Google Cloud) its gender.
  note: string;
  // Google Cloud voices speak one language each; null for the rest.
  language: string | null;
}

export interface SpeechModel {
  id: string;
  label: string;
  provider: SpeechProvider;
  family: SpeechFamily;
  blurb: string;
  centsPerMinute: number;
  retires: string | null;
  replacedBy: string | null;
  key: SpeechKeyId;
  keyLabel: string;
  // Empty when its voices are asked of the provider (Google Cloud).
  voices: SpeechVoice[];
  defaultVoice: string;
  isDefault: boolean;
}

// Whether Read aloud's engine setting names a cloud voice rather than one that
// reads on this computer.
export function isCloudEngine(engine: string | undefined): engine is SpeechProvider {
  return engine === "openai" || engine === "google";
}

export const PROVIDER_NAME: Record<SpeechProvider, string> = { openai: "OpenAI", google: "Google" };

export const SPEECH_KEY_URL: Record<SpeechKeyId, string> = {
  openai: "https://platform.openai.com/api-keys",
  gemini: "https://aistudio.google.com/apikey",
  "google-cloud": "https://console.cloud.google.com/apis/credentials",
};

// Where a Google Cloud key's project turns the API on.
export const CLOUD_TTS_API_URL = "https://console.cloud.google.com/apis/library/texttospeech.googleapis.com";

// Whisper timing a video's words, on top of the voice.
export const WHISPER_CENTS_PER_MINUTE = 0.6;

const FAMILY_TITLE: Record<SpeechFamily, string> = {
  Realtime: "OpenAI Realtime",
  Speech: "OpenAI speech · retiring",
  Gemini: "Gemini · Gemini API key",
  "Google Cloud": "Google Cloud · Cloud API key",
};

export function familyTitle(model: SpeechModel): string {
  return FAMILY_TITLE[model.family];
}

export function modelsOf(models: SpeechModel[], provider: SpeechProvider): SpeechModel[] {
  return models.filter((m) => m.provider === provider);
}

// The model a saved id means: itself, else (unknown, or stopped working) its
// provider's default.
export function modelFor(models: SpeechModel[], provider: SpeechProvider, id?: string): SpeechModel | null {
  const of = modelsOf(models, provider);
  return of.find((m) => m.id === id) ?? of.find((m) => m.isDefault) ?? of[0] ?? null;
}

export type SpeechPriceUnit = "minute" | "hour";

export const DEFAULT_LISTEN_HOURS = 5;
export const MAX_LISTEN_HOURS = 100;

export const PRICE_PER: Record<SpeechPriceUnit, { short: string; words: string; column: string }> = {
  minute: { short: "/min", words: "a minute", column: "Per minute" },
  hour: { short: "/hour", words: "an hour", column: "Per hour" },
};

// The space never breaks a price in two.
function dollars(amount: number, digits: number): string {
  const least = 10 ** -digits;
  if (amount < least) return `<\u00a0$${least.toFixed(digits)}`;
  return `≈\u00a0$${amount.toFixed(digits)}`;
}

// What speech costs in dollars: a minute to a tenth of a cent ("≈ $0.025"), an
// hour to the cent ("≈ $1.50").
export function speechPrice(centsPerMinute: number, unit: SpeechPriceUnit = "minute"): string {
  const amount = (centsPerMinute * (unit === "hour" ? 60 : 1)) / 100;
  return dollars(amount, unit === "minute" && amount < 1 ? 3 : 2);
}

// "≈ $0.025/min", "≈ $1.50/hour".
export function pricePer(centsPerMinute: number, unit: SpeechPriceUnit = "minute"): string {
  return `${speechPrice(centsPerMinute, unit)}${PRICE_PER[unit].short}`;
}

// A month of `hours` hours of speech: to the cent, past $100 to the dollar.
export function monthPrice(centsPerMinute: number, hours: number): string {
  const amount = (centsPerMinute * 60 * hours) / 100;
  return dollars(amount, amount >= 100 ? 0 : 2);
}

export function shortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

const LANGUAGES = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" });
  } catch {
    return null;
  }
})();

// "American English" for en-US, "German (Germany)" for de-DE.
export function languageName(code: string): string {
  try {
    return LANGUAGES?.of(code) ?? code;
  } catch {
    return code;
  }
}

export function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

// "Marin", "Kore", and "Voice F" for Google Cloud's lettered voices.
export function voiceName(voice: SpeechVoice): string {
  if (/^[A-Z0-9]$/.test(voice.name)) return `Voice ${voice.name}`;
  return capitalized(voice.name);
}

// A voice by its id alone: "Marin", "Kore" for en-US-Chirp3-HD-Kore, "Neural2 F"
// for en-US-Neural2-F.
export function voiceLabel(id: string): string {
  const parts = id.split("-");
  const last = parts[parts.length - 1];
  if (parts.length > 3 && last.length === 1) return `${parts.slice(2, -1).join(" ")} ${last}`;
  return capitalized(last);
}

export function languagesOf(voices: SpeechVoice[]): string[] {
  const codes = [...new Set(voices.map((v) => v.language).filter((l): l is string => !!l))];
  const named = codes.map((code) => [code, languageName(code)] as const);
  return named.sort((a, b) => a[1].localeCompare(b[1])).map(([code]) => code);
}

// The voice to keep when the model or language changes: the current one when
// it's among `voices` (in `language`, when given), else one with the same name
// there, else the model's default, else the first.
export function keptVoice(
  model: SpeechModel,
  voices: SpeechVoice[],
  current: string | undefined,
  language?: string | null,
): string {
  const pool = language ? voices.filter((v) => v.language === language) : voices;
  if (current && pool.some((v) => v.id === current)) return current;
  const short = current?.split("-").pop()?.toLowerCase();
  const same = short && pool.find((v) => v.name.toLowerCase() === short);
  if (same) return same.id;
  if (pool.some((v) => v.id === model.defaultVoice)) return model.defaultVoice;
  return pool[0]?.id ?? voices[0]?.id ?? model.defaultVoice;
}

// A Google Cloud voice's language: "de-DE" for de-DE-Neural2-B, read from the
// list when it has the voice, else from the name.
export function languageOfVoice(voices: SpeechVoice[] | null, id: string): string | null {
  const listed = voices?.find((v) => v.id === id)?.language;
  if (listed) return listed;
  return /^[a-z]{2,3}-[A-Z]{2}-/.test(id) ? id.split("-").slice(0, 2).join("-") : null;
}
