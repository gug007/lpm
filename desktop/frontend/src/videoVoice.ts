import { useShallow } from "zustand/react/shallow";
import { VideoVoiceSample } from "../bridge/commands";
import type { GenerateKeys } from "./generate";
import { DEFAULT_KOKORO_VOICE, kokoroVoiceShortName } from "./kokoroVoices";
import { MACHINE } from "./machineWords";
import {
  modelFor,
  PROVIDER_NAME,
  voiceLabel,
  WHISPER_CENTS_PER_MINUTE,
  type SpeechModel,
  type SpeechProvider,
} from "./speech";
import { useSettingsStore, type Settings, type VideoNarrator } from "./store/settings";

// Who narrates a video answer, as the Video settings window and the Video
// button's hover card show it. explaincast voices on this computer unless told
// otherwise.
export interface VideoVoice {
  narrator: VideoNarrator;
  // Kokoro's voice on this computer, or the cloud voice; unset for the model's own.
  voice: string | undefined;
  // The cloud model picked; unset for its provider's default.
  model: string | undefined;
}

// The voice videos had before there was a choice of model.
const DEFAULT_OPENAI_VOICE = "marin";

type VideoVoiceSettings = Pick<
  Settings,
  "videoNarrator" | "videoLocalVoice" | "videoCloudVoice" | "videoOpenAiModel" | "videoGoogleModel" | "videoGoogleVoice"
>;

function videoVoiceOf(settings: VideoVoiceSettings): VideoVoice {
  switch (settings.videoNarrator) {
    case "openai":
      return { narrator: "openai", model: settings.videoOpenAiModel, voice: settings.videoCloudVoice ?? DEFAULT_OPENAI_VOICE };
    case "google":
      return { narrator: "google", model: settings.videoGoogleModel, voice: settings.videoGoogleVoice };
    default:
      return { narrator: "local", model: undefined, voice: settings.videoLocalVoice ?? DEFAULT_KOKORO_VOICE };
  }
}

export function useVideoVoice(): VideoVoice {
  return useSettingsStore(useShallow(videoVoiceOf));
}

// How a Google voice's words get timed: by Whisper with videos' OpenAI key,
// else by the local voice's transcriber on this computer, else not yet. Null while
// still unknown.
export function videoTiming(
  keys: GenerateKeys | null,
  localVoiceReady: boolean | null,
): "whisper" | "here" | "missing" | null {
  if (!keys) return null;
  if (keys.openai) return "whisper";
  if (localVoiceReady === null) return null;
  return localVoiceReady ? "here" : "missing";
}

// What timing a minute of video's words costs: Whisper's, unless this
// computer times them.
export function timingCents(timedHere: boolean): number {
  return timedHere ? 0 : WHISPER_CENTS_PER_MINUTE;
}

// What a minute of video costs with `model`: the voice and its timing.
export function videoCents(model: SpeechModel, timedHere = false): number {
  return model.centsPerMinute + timingCents(timedHere);
}

/** The shortest and the longest a video comes out. */
export type VideoMinutes = readonly [from: number, to: number];

// What that much video costs with `model`: "about 2¢", "about 4–6¢", "under 1¢".
function videoCost(model: SpeechModel, minutes: VideoMinutes): string {
  const [low, high] = minutes.map((m) => Math.round(videoCents(model) * m));
  if (high < 1) return "under 1¢";
  return low < 1 || low === high ? `about ${high}¢` : `about ${low}–${high}¢`;
}

// The voice, then what goes with it: a cloud one's price for a video this long
// or for each minute (unknown until the models are), or that it's this
// computer's and free.
export function videoVoiceSummary(
  { narrator, voice, model }: VideoVoice,
  models: SpeechModel[] | null,
  minutes?: VideoMinutes,
): { name: string; note: string | null } {
  if (narrator === "local") {
    return { name: kokoroVoiceShortName(voice ?? DEFAULT_KOKORO_VOICE), note: `${MACHINE.thisMachine} · free` };
  }
  const picked = models ? modelFor(models, narrator, model) : null;
  const id = voice ?? picked?.defaultVoice;
  return {
    name: id ? voiceLabel(id) : PROVIDER_NAME[narrator],
    note: picked && `voice ${minutes ? videoCost(picked, minutes) : `${videoCost(picked, [1, 1])} a minute`}`,
  };
}

// A cloud voice as explaincast spells it (video_settings.rs): "openai/marin"
// for the model it always had, else "google:gemini-3.8-flash-tts/Kore".
export function explaincastVoice(provider: SpeechProvider, model: string, voice: string): string {
  return model === "gpt-4o-mini-tts" ? `openai/${voice}` : `${provider}:${model}/${voice}`;
}

// A few seconds of an explaincast voice, spoken by explaincast so it sounds
// the way a video will: a URL to play, or "" where there's none (the demo).
export function videoSample(voice: string): Promise<string> {
  return VideoVoiceSample(voice).then((clip: string) => (clip ? `data:audio/wav;base64,${clip}` : ""));
}
