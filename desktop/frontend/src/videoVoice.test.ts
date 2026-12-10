import { describe, expect, it } from "vitest";
import { kokoroVoiceName } from "./kokoroVoices";
import type { SpeechModel } from "./speech";
import { explaincastVoice, videoVoiceSummary } from "./videoVoice";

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
  isDefault: true,
  ...over,
});

const MODELS = [
  model({}),
  model({ id: "gpt-realtime-2.1", centsPerMinute: 8, isDefault: false }),
  model({ id: "gemini-3.8-flash-tts", provider: "google", family: "Gemini", centsPerMinute: 2.7, key: "gemini", defaultVoice: "Kore" }),
  model({ id: "google-neural2", provider: "google", family: "Google Cloud", centsPerMinute: 1.4, key: "google-cloud", isDefault: false }),
];

describe("video voices", () => {
  it("spells a Kokoro voice's accent and sex out", () => {
    expect(kokoroVoiceName("af_heart")).toBe("Heart · American female");
    expect(kokoroVoiceName("bm_george")).toBe("George · British male");
    expect(kokoroVoiceName("jf_alpha")).toBe("Alpha · female");
    expect(kokoroVoiceName("custom")).toBe("custom");
  });

  it("sums a voice up as its name, where it runs and what a minute costs with timing", () => {
    expect(videoVoiceSummary({ narrator: "openai", voice: "marin", model: undefined }, MODELS)).toEqual({
      name: "Marin",
      where: "OpenAI",
      cost: "≈\u00a0$0.021/min",
    });
    expect(videoVoiceSummary({ narrator: "openai", voice: "cedar", model: "gpt-realtime-2.1" }, MODELS).cost).toBe(
      "≈\u00a0$0.086/min",
    );
    expect(videoVoiceSummary({ narrator: "google", voice: undefined, model: undefined }, MODELS)).toEqual({
      name: "Kore",
      where: "Google",
      cost: "≈\u00a0$0.033/min",
    });
    expect(
      videoVoiceSummary({ narrator: "google", voice: "en-US-Neural2-F", model: "google-neural2" }, MODELS).name,
    ).toBe("Neural2 F");
    expect(videoVoiceSummary({ narrator: "local", voice: "af_heart", model: undefined }, null)).toEqual({
      name: "Heart",
      where: "this Mac",
      cost: "free",
    });
  });

  it("waits for the models before pricing a cloud voice", () => {
    expect(videoVoiceSummary({ narrator: "openai", voice: "marin", model: undefined }, null).cost).toBeNull();
  });

  it("names a cloud voice the way explaincast reads it", () => {
    expect(explaincastVoice("openai", "gpt-4o-mini-tts", "marin")).toBe("openai/marin");
    expect(explaincastVoice("openai", "gpt-realtime-2.1-mini", "cedar")).toBe("openai:gpt-realtime-2.1-mini/cedar");
    expect(explaincastVoice("google", "gemini-3.8-flash-tts", "Kore")).toBe("google:gemini-3.8-flash-tts/Kore");
  });
});
