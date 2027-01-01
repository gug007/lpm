// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from "vitest";
import type { SpeechModel } from "../speech";

const voices = (...ids: string[]) => ids.map((id) => ({ id, name: id, note: "", language: null }));
const MODELS = vi.hoisted(() => [] as SpeechModel[]);
const settings = vi.hoisted(() => ({ now: {} as Record<string, unknown> }));
vi.mock("../notifications/toast", () => ({ toast: { warning: vi.fn() } }));
vi.mock("../components/settings/machineCommands", () => ({ LOCAL_COMMANDS: { speech: {} } }));
vi.mock("../components/settings/openReadAloudSettings", () => ({ openReadAloudSettings: vi.fn() }));
vi.mock("../hooks/useSpeechModels", () => ({ speechModels: async () => MODELS }));
vi.mock("../store/settings", () => ({ getSettings: () => settings.now }));
vi.mock("../store/tts", async () => ({ useTTSStore: (await import("zustand")).create(() => ({ status: "idle" })) }));

import { toast } from "../notifications/toast";
import { useTTSStore } from "../store/tts";
import { voiceChange, watchVoiceChange } from "./voiceChange";

const model = (m: Partial<SpeechModel>): SpeechModel => ({
  id: "", label: "", provider: "openai", family: "Speech", blurb: "", centsPerMinute: 1, retires: null, replacedBy: null,
  key: "openai", keyLabel: "OpenAI", voices: [], defaultVoice: "marin", isDefault: false, ...m,
});
MODELS.push(
  model({ id: "new", label: "New", centsPerMinute: 2.5, voices: voices("marin", "alloy") }),
  model({ id: "old", label: "Old", centsPerMinute: 1.5, voices: voices("marin", "alloy", "fable"), isDefault: true, retires: "2027-01-06", replacedBy: "new" }),
  ...["one", "two", "three"].map((id) => model({ id, label: id, retires: "2027-01-06", replacedBy: "new" })),
  model({ id: "gemini", provider: "google", isDefault: true, voices: voices("Kore"), defaultVoice: "Kore" }),
);

const read = async () => {
  useTTSStore.setState({ status: "idle" });
  useTTSStore.setState({ status: "loading" });
  await new Promise((done) => setTimeout(done));
};
watchVoiceChange();

beforeEach(() => {
  localStorage.clear();
  vi.mocked(toast.warning).mockClear();
  settings.now = { ttsEngine: "openai" };
});

it("says when the voice changes, what takes over and at what price", () => {
  expect(voiceChange({ ttsEngine: "openai" }, MODELS)).toMatchObject({
    title: "Your reading voice changes on Jan 6, 2027",
    description: "OpenAI is ending Old. New takes over, at ≈\u00a0$0.025/min instead of ≈\u00a0$0.015/min.",
  });
});

it("names the voice that takes the place of one that goes", () => {
  const change = voiceChange({ ttsEngine: "openai", ttsOpenAiModel: "old", ttsOpenAiVoice: "fable" }, MODELS);
  expect(change?.description).toContain("Fable becomes Marin.");
});

it("has nothing to say of a voice that stays", () => {
  expect(voiceChange({ ttsEngine: "kokoro" }, MODELS)).toBeNull();
  expect(voiceChange({ ttsEngine: "google" }, MODELS)).toBeNull();
  expect(voiceChange({ ttsEngine: "openai", ttsOpenAiModel: "new" }, MODELS)).toBeNull();
});

it("tells once, when a reading starts", async () => {
  await read();
  await read();
  expect(toast.warning).toHaveBeenCalledOnce();
});

it("tells of each voice once, however often they're switched", async () => {
  for (const ttsOpenAiModel of ["one", "two", "one", "two"]) {
    settings.now = { ttsEngine: "openai", ttsOpenAiModel };
    await read();
  }
  expect(toast.warning).toHaveBeenCalledTimes(2);
});

it("tells once even where nothing can be saved", async () => {
  const save = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  settings.now = { ttsEngine: "openai", ttsOpenAiModel: "three" };
  await read();
  await read();
  expect(toast.warning).toHaveBeenCalledOnce();
  save.mockRestore();
});

it("stays quiet for the free voice", async () => {
  settings.now = { ttsEngine: "kokoro" };
  await read();
  expect(toast.warning).not.toHaveBeenCalled();
});
