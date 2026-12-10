import { CLOUD_TTS_API_URL, SPEECH_KEY_URL, type SpeechKeyId } from "../../speech";
import { OutLink } from "./OutLink";

// Where a missing key is made; a Google Cloud key also needs Text-to-Speech
// turned on for its project.
export function KeyLinks({ keyId }: { keyId: SpeechKeyId }) {
  return (
    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
      <OutLink href={SPEECH_KEY_URL[keyId]}>Get a key</OutLink>
      {keyId === "google-cloud" && <OutLink href={CLOUD_TTS_API_URL}>Turn on Text-to-Speech</OutLink>}
    </span>
  );
}
