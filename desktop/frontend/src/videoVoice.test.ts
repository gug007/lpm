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
      note: "voice about 2¢ a minute",
    });
    expect(videoVoiceSummary({ narrator: "openai", voice: "cedar", model: "gpt-realtime-2.1" }, MODELS).note).toBe(
      "voice about 9¢ a minute",
    );
    expect(videoVoiceSummary({ narrator: "google", voice: undefined, model: undefined }, MODELS)).toEqual({
      name: "Kore",
      note: "voice about 3¢ a minute",
    });
    expect(
      videoVoiceSummary({ narrator: "google", voice: "en-US-Neural2-F", model: "google-neural2" }, MODELS).name,
    ).toBe("Neural2 F");
    expect(videoVoiceSummary({ narrator: "local", voice: "af_heart", model: undefined }, null)).toEqual({
      name: "Heart",
      note: "this Mac · free",
    });
  });

  it("waits for the models before pricing a cloud voice", () => {
    expect(videoVoiceSummary({ narrator: "openai", voice: "marin", model: undefined }, null).note).toBeNull();
  });

  it("prices a cloud voice for the length of the video", () => {
    const marin = { narrator: "openai", voice: "marin", model: undefined } as const;
    expect(videoVoiceSummary(marin, MODELS, [1, 1]).note).toBe("voice about 2¢");
    expect(videoVoiceSummary(marin, MODELS, [2, 3]).note).toBe("voice about 4–6¢");
    const cheap = [model({ centsPerMinute: 0, isDefault: true })];
    expect(videoVoiceSummary(marin, cheap, [0.5, 0.5]).note).toBe("voice under 1¢");
    expect(videoVoiceSummary(marin, cheap, [0.5, 1]).note).toBe("voice about 1¢");
  });

  it("names a cloud voice the way explaincast reads it", () => {
    expect(explaincastVoice("openai", "gpt-4o-mini-tts", "marin")).toBe("openai/marin");
    expect(explaincastVoice("openai", "gpt-realtime-2.1-mini", "cedar")).toBe("openai:gpt-realtime-2.1-mini/cedar");
    expect(explaincastVoice("google", "gemini-3.8-flash-tts", "Kore")).toBe("google:gemini-3.8-flash-tts/Kore");
  });
});
