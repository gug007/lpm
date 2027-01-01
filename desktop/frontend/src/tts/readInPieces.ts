import { SpeechSpeak, SpeechStop } from "../../bridge/commands";
import { base64ToBytes } from "../download";
import { speechPieces } from "./speechPieces";

// Pieces asked for beyond the one the voice is waiting on.
const AHEAD = 2;

// The reading Phonon may still have sentences to speak for.
let phononReads: string | null = null;

/** Ends what Phonon was still asked for, when its reading stops or moves on. */
export function stopPieces(): void {
  if (phononReads) void SpeechStop(phononReads).catch(() => {});
  phononReads = null;
}

/**
 * Reads `segment` with the voice picked in Settings when it's Phonon or a cloud
 * one (speech/aloud.rs), a few sentences at a time, handing the clips over in
 * order, each asked for once there's `room` for it. Clips stop being handed
 * over once `current` says the reading was replaced; a failed request throws.
 */
export async function readInPieces(
  segment: string,
  // Phonon speaks a sentence in a fraction of a second, so each can be its own
  // piece, which keeps the word marked close to the one heard.
  bySentence: boolean,
  current: () => boolean,
  onClip: (audio: ArrayBuffer, from: number, to: number) => void,
  room: () => Promise<void>,
): Promise<void> {
  const pieces = speechPieces(segment, undefined, bySentence ? Infinity : 1);
  const reading = crypto.randomUUID();
  if (bySentence) phononReads = reading;
  const asked = new Map<number, Promise<string>>();
  const ask = (i: number) => {
    if (i >= pieces.length || asked.has(i)) return;
    const request = SpeechSpeak(segment.slice(pieces[i].start, pieces[i].end), reading);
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
    if (!audio && bySentence) return; // another window's reading took Phonon over
    onClip(base64ToBytes(audio).buffer as ArrayBuffer, pieces[i].start, pieces[i].end);
  }
  if (phononReads === reading) phononReads = null;
}
