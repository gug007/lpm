import type { SpeechKeyId } from "./speech";

const USES: Record<SpeechKeyId, string> = {
  openai: "GPT Image and the OpenAI voices, in Text to Speech too,",
  gemini: "Nano Banana images and the Gemini voices, in Text to Speech too,",
  "google-cloud": "The Chirp 3 HD, Studio, Neural2 and WaveNet voices, in Text to Speech too,",
};

const VIDEO_USES: Record<SpeechKeyId, string> = {
  openai: "the OpenAI voices or Whisper's word timing",
  gemini: "the Gemini voices",
  "google-cloud": "the Google Cloud voices",
};

/** What stops when the key kept on `where` ("this computer", a connected one's name) goes. */
export function keyRemovalText(key: SpeechKeyId, where: string): string {
  return `${USES[key]} stop working on ${where} until you paste a key again. lpm can't show you the saved one.`;
}

/** The same for a key kept for videos alone. */
export function videoKeyRemovalText(key: SpeechKeyId): string {
  return `New videos can't use ${VIDEO_USES[key]} until you paste a key again. lpm can't show you the saved one. Its key in Images & speech stays.`;
}
