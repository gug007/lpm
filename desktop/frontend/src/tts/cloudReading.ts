import { SpeechSpeak } from "../../bridge/commands";
import { base64ToBytes } from "../download";
import { speechPieces } from "./speechPieces";

// Pieces asked for beyond the one the voice is waiting on.
const AHEAD = 2;

/**
 * Reads `segment` with the cloud voice picked in Settings (OpenAI's or
 * Google's, speech/commands.rs) a few sentences at a time, handing the clips
 * over in order, each asked for once there's `room` for it. Clips stop being
 * handed over once `current` says the reading was replaced; a failed request
 * throws.
 */
export async function readWithCloudVoice(
  segment: string,
  current: () => boolean,
  onClip: (audio: ArrayBuffer, from: number, to: number) => void,
  room: () => Promise<void>,
): Promise<void> {
  const pieces = speechPieces(segment);
  const asked = new Map<number, Promise<string>>();
  const ask = (i: number) => {
    if (i >= pieces.length || asked.has(i)) return;
    const request = SpeechSpeak(segment.slice(pieces[i].start, pieces[i].end));
    // Awaited in turn below; a reading that ends first never looks at it.
    request.catch(() => {});
    asked.set(i, request);
  };
  for (let i = 0; i < pieces.length; i++) {
    await room();
    if (!current()) return;
    for (let k = i; k <= i + AHEAD; k++) ask(k);
    const audio = await asked.get(i)!;
    asked.delete(i);
    if (!current()) return;
    onClip(base64ToBytes(audio).buffer as ArrayBuffer, pieces[i].start, pieces[i].end);
  }
}
