import type { SpeechVoice } from "./speech";

// Kokoro voices: accent and sex, then a name. Text to Speech and video
// narration both offer these.
export const KOKORO_VOICES = ["af_heart", "af_bella", "af_sarah", "am_adam", "am_michael", "bf_emma", "bm_george"];

export const DEFAULT_KOKORO_VOICE = "af_heart";

const ACCENTS: Record<string, string> = { a: "American", b: "British" };
const SEXES: Record<string, string> = { f: "female", m: "male" };

const VOICE_ID = /^([a-z])([fm])_([a-z]+)$/;

// "af_heart" → "Heart"; an id in no known shape stays as is.
export function kokoroVoiceShortName(id: string): string {
  const m = VOICE_ID.exec(id);
  return m ? m[3].charAt(0).toUpperCase() + m[3].slice(1) : id;
}

// "af_heart" → "American female"; empty for an id in no known shape.
function kokoroVoiceNote(id: string): string {
  const m = VOICE_ID.exec(id);
  return m ? [ACCENTS[m[1]], SEXES[m[2]]].filter(Boolean).join(" ") : "";
}

/** The voices to pick from, and `picked` when Settings holds another. */
export const kokoroVoices = (picked: string): SpeechVoice[] =>
  [...new Set([...KOKORO_VOICES, picked])].map((id) => ({
    id,
    name: kokoroVoiceShortName(id),
    note: kokoroVoiceNote(id),
    language: null,
  }));

// "af_heart" → "Heart · American female"; an id in no known shape stays as is.
export function kokoroVoiceName(id: string): string {
  const note = kokoroVoiceNote(id);
  return note ? `${kokoroVoiceShortName(id)} · ${note}` : id;
}
