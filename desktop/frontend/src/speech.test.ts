import { describe, expect, it } from "vitest";
import {
  isCloudEngine,
  keptVoice,
  languageName,
  languageOfVoice,
  languagesOf,
  modelFor,
  monthPrice,
  pricePer,
  speechPrice,
  voiceLabel,
  voiceName,
  type SpeechModel,
  type SpeechVoice,
} from "./speech";

const model = (over: Partial<SpeechModel>): SpeechModel => ({
  id: "gpt-4o-mini-tts",
  label: "GPT-4o mini TTS",
  provider: "openai",
  family: "Speech",
  blurb: "",
  centsPerMinute: 1.5,
  retires: null,
  replacedBy: null,
  key: "openai",
  keyLabel: "OpenAI",
  voices: [],
  defaultVoice: "marin",
  isDefault: false,
  ...over,
});

const cloud = (id: string): SpeechVoice => ({ id, name: id.split("-").pop()!, note: "", language: id.slice(0, 5) });

const CHIRP = model({ id: "google-chirp3-hd", provider: "google", family: "Google Cloud", defaultVoice: "en-US-Chirp3-HD-Kore" });
const CHIRP_VOICES = [
  cloud("en-US-Chirp3-HD-Kore"),
  cloud("en-US-Chirp3-HD-Puck"),
  cloud("de-DE-Chirp3-HD-Kore"),
  cloud("de-DE-Chirp3-HD-Puck"),
  cloud("ja-JP-Chirp3-HD-Aoede"),
];

describe("cloud voices", () => {
  it("keeps the voice's name when the language changes", () => {
    expect(keptVoice(CHIRP, CHIRP_VOICES, "en-US-Chirp3-HD-Puck", "de-DE")).toBe("de-DE-Chirp3-HD-Puck");
    expect(keptVoice(CHIRP, CHIRP_VOICES, "en-US-Chirp3-HD-Puck", "en-US")).toBe("en-US-Chirp3-HD-Puck");
  });

  it("falls back to a voice in the language when the name isn't there", () => {
    expect(keptVoice(CHIRP, CHIRP_VOICES, "en-US-Chirp3-HD-Puck", "ja-JP")).toBe("ja-JP-Chirp3-HD-Aoede");
  });

  it("carries a voice between models that share its name, else takes the model's default", () => {
    const gemini = model({ id: "gemini-3.8-flash-tts", provider: "google", defaultVoice: "Kore" });
    const voices = [{ id: "Kore", name: "Kore", note: "Firm", language: null }, { id: "Puck", name: "Puck", note: "", language: null }];
    expect(keptVoice(gemini, voices, "en-US-Chirp3-HD-Puck")).toBe("Puck");
    expect(keptVoice(gemini, voices, "marin")).toBe("Kore");
    expect(keptVoice(gemini, voices, undefined)).toBe("Kore");
  });

  it("reads a Google Cloud voice's language from the list, else from its name", () => {
    expect(languageOfVoice(CHIRP_VOICES, "de-DE-Chirp3-HD-Kore")).toBe("de-DE");
    expect(languageOfVoice(null, "fr-FR-Neural2-B")).toBe("fr-FR");
    expect(languageOfVoice(null, "marin")).toBeNull();
    expect(languagesOf(CHIRP_VOICES).map(languageName)).toEqual(["American English", "German (Germany)", "Japanese (Japan)"]);
  });

  it("names voices the way people say them", () => {
    expect(voiceLabel("marin")).toBe("Marin");
    expect(voiceLabel("en-US-Chirp3-HD-Kore")).toBe("Kore");
    expect(voiceLabel("en-US-Neural2-F")).toBe("Neural2 F");
    expect(voiceName({ id: "en-US-Neural2-F", name: "F", note: "FEMALE", language: "en-US" })).toBe("Voice F");
  });

  it("prices a minute in dollars, to a tenth of a cent", () => {
    expect(speechPrice(0.4)).toBe("≈\u00a0$0.004");
    expect(speechPrice(2.5)).toBe("≈\u00a0$0.025");
    expect(speechPrice(8)).toBe("≈\u00a0$0.080");
    expect(speechPrice(14.4)).toBe("≈\u00a0$0.144");
    expect(speechPrice(120)).toBe("≈\u00a0$1.20");
    expect(speechPrice(0.01)).toBe("<\u00a0$0.001");
    expect(pricePer(2.5)).toBe("≈\u00a0$0.025/min");
  });

  it("prices an hour to the cent", () => {
    expect(speechPrice(0.4, "hour")).toBe("≈\u00a0$0.24");
    expect(speechPrice(2.5, "hour")).toBe("≈\u00a0$1.50");
    expect(speechPrice(14.4, "hour")).toBe("≈\u00a0$8.64");
    expect(speechPrice(0.01, "hour")).toBe("<\u00a0$0.01");
    expect(pricePer(8, "hour")).toBe("≈\u00a0$4.80/hour");
  });

  it("prices a month of the hours listened, to the dollar past $100", () => {
    expect(monthPrice(0.4, 5)).toBe("≈\u00a0$1.20");
    expect(monthPrice(2.7, 10)).toBe("≈\u00a0$16.20");
    expect(monthPrice(14.4, 40)).toBe("≈\u00a0$346");
    expect(monthPrice(0.001, 1)).toBe("<\u00a0$0.01");
  });

  it("resolves a saved model, or the provider's default when it's gone", () => {
    const models = [
      model({ id: "gpt-realtime-2.1" }),
      model({ id: "gpt-4o-mini-tts", isDefault: true }),
      model({ id: "gemini-3.8-flash-tts", provider: "google", isDefault: true }),
    ];
    expect(modelFor(models, "openai", "gpt-realtime-2.1")?.id).toBe("gpt-realtime-2.1");
    expect(modelFor(models, "openai", "tts-1")?.id).toBe("gpt-4o-mini-tts");
    expect(modelFor(models, "google", undefined)?.id).toBe("gemini-3.8-flash-tts");
    expect(modelFor([], "google", undefined)).toBeNull();
  });

  it("tells a cloud engine from Kokoro", () => {
    expect(isCloudEngine("openai")).toBe(true);
    expect(isCloudEngine("google")).toBe(true);
    expect(isCloudEngine("kokoro")).toBe(false);
    expect(isCloudEngine(undefined)).toBe(false);
  });
});
