import { VideoVoices } from "../../../bridge/commands";
import type { SpeechVoice } from "../../speech";
import { LOCAL_SPEECH, type SpeechCommands } from "../settings/speechCommands";

// The cloud voices as videos use them: this Mac's models, with Google Cloud's
// voices listed with videos' own key. Samples are explaincast's (videoVoice.ts).
export const VIDEO_SPEECH: SpeechCommands = {
  models: LOCAL_SPEECH.models,
  voices: (model) => VideoVoices(model).then((v) => (Array.isArray(v) ? (v as SpeechVoice[]) : [])),
  sample: LOCAL_SPEECH.sample,
};
