import { describe, expect, it } from "vitest";
import type { SpeechModel, SpeechVoice } from "../speech";
import { engineOf, readAloudEngines } from "./readAloudEngines";

const voice = (id: string): SpeechVoice => ({ id, name: id, note: "", language: null });

const model = (over: Partial<SpeechModel>): SpeechModel => ({
  id: "gpt-realtime-2.1-mini",
  label: "GPT Realtime 2.1 mini",
  provider: "openai",
  family: "Realtime",
  blurb: "",
  centsPerMinute: 2.5,
  retires: null,
  replacedBy: null,
  key: "openai",
  keyLabel: "OpenAI",
  voices: [voice("marin"), voice("cedar"), voice("alloy")],
  defaultVoice: "marin",
  isDefault: true,
  ...over,
});

const MODELS = [
  model({}),
  model({
    id: "gemini-3.8-flash-tts",
    provider: "google",
    family: "Gemini",
    centsPerMinute: 2.7,
    key: "gemini",
    voices: [voice("Kore"), voice("Puck")],
    defaultVoice: "Kore",
  }),
  model({
    id: "chirp3-hd",
    provider: "google",
    family: "Google Cloud",
    key: "google-cloud",
    voices: [],
    defaultVoice: "en-US-Chirp3-HD-Kore",
    isDefault: false,
  }),
];

const ALL_KEYS = { openai: true, gemini: true, "google-cloud": true };

const READY = { kokoro: "installed", phonon: "installed" } as const;

describe("readAloudEngines", () => {
  it("lists Kokoro, Phonon, OpenAI and Google with the voice each reads in and its price", () => {
    const [kokoro, phonon, openai, google] = readAloudEngines({ ttsVoice: "bm_george" }, MODELS, ALL_KEYS, READY);
    expect(kokoro).toMatchObject({ id: "kokoro", name: "Kokoro", voice: "George", price: "Free", blocked: null });
    expect(phonon).toMatchObject({ id: "phonon", name: "Phonon", voice: "Everly", price: "Free", blocked: null });
    expect(openai).toMatchObject({ id: "openai", voice: "Alloy", blocked: null });
    expect(openai.price).toBe("$0.025/min");
    expect(google).toMatchObject({ id: "google", voice: "Kore", blocked: null });
    expect(google.price).toBe("$0.027/min");
  });

  it("prices by the hour when Settings does", () => {
    const [, , openai] = readAloudEngines({ speechPriceUnit: "hour" }, MODELS, ALL_KEYS, READY);
    expect(openai.price).toBe("$1.50/h");
  });

  it("names each engine's saved voice, or its model's default when the model lacks it", () => {
    const [, , openai, google] = readAloudEngines(
      { ttsOpenAiVoice: "cedar", ttsGoogleVoice: "Nova" },
      MODELS,
      ALL_KEYS,
      READY,
    );
    expect(openai.voice).toBe("Cedar");
    expect(google.voice).toBe("Kore");
  });

  it("keeps a Google Cloud voice that's only known by its id", () => {
    const [, , , google] = readAloudEngines(
      { ttsGoogleModel: "chirp3-hd", ttsGoogleVoice: "de-DE-Neural2-B" },
      MODELS,
      ALL_KEYS,
      READY,
    );
    expect(google.voice).toBe("Neural2 B");
  });

  it("asks for the key the engine's model bills", () => {
    const [, , openai, google] = readAloudEngines(
      { ttsGoogleModel: "chirp3-hd" },
      MODELS,
      { openai: false, gemini: true, "google-cloud": false },
      READY,
    );
    expect(openai.blocked).toEqual({ label: "Add key", row: "tts.key" });
    expect(google.blocked).toEqual({ label: "Add key", row: "tts.key" });
  });

  it("sends Kokoro to its install row until it's there", () => {
    expect(readAloudEngines({}, MODELS, ALL_KEYS, { kokoro: "not-installed" })[0].blocked).toEqual({
      label: "Install",
      row: "tts.kokoro",
    });
    expect(readAloudEngines({}, MODELS, ALL_KEYS, { kokoro: "installing" })[0].blocked).toEqual({
      label: "Installing…",
      row: "tts.kokoro",
      busy: true,
    });
    expect(readAloudEngines({}, MODELS, ALL_KEYS, { kokoro: "checking" })[0].blocked).toBeNull();
  });

  it("names Phonon's saved voice, and sends it to its own install row", () => {
    const [, phonon] = readAloudEngines({ ttsPhononVoice: "Hugh" }, MODELS, ALL_KEYS, {
      kokoro: "installed",
      phonon: "not-installed",
    });
    expect(phonon).toMatchObject({ voice: "Hugh", blocked: { label: "Install", row: "tts.phonon" } });
  });

  it("blocks nothing while the keys and models are still being asked for", () => {
    const [, , openai, google] = readAloudEngines({}, null, null, {});
    expect(openai).toMatchObject({ voice: null, price: null, blocked: null });
    expect(google).toMatchObject({ voice: null, price: null, blocked: null });
  });
});

describe("engineOf", () => {
  it("reads an unset or unknown engine as Kokoro", () => {
    expect(engineOf(undefined)).toBe("kokoro");
    expect(engineOf("piper")).toBe("kokoro");
    expect(engineOf("google")).toBe("google");
    expect(engineOf("phonon")).toBe("phonon");
  });
});
