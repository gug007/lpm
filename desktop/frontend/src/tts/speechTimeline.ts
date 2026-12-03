import type { ClipSound } from "./clipSound";
import {
  estimateWithPauses,
  lastAtOrBefore,
  timesFromTokens,
  wordAt,
  wordsIn,
  type Span,
  type SpokenToken,
  type TimedWord,
} from "./timedWords";

interface Clip extends Span {
  tokens: SpokenToken[] | null;
  /** Once decoded: how long the clip is, and when each of its words is heard. */
  timed: { duration: number; words: TimedWord[] } | null;
}

export interface SpeechTimeline {
  /** A clip the engine says covers `text`, looked for where the last one ended. */
  addSpoken(text: string, tokens: SpokenToken[]): void;
  /** A clip of `segment.slice(from, to)`, as it was asked for. */
  addRange(from: number, to: number): void;
  /** The player has decoded clip `index`: its words now get their times, from `sound` when the engine gave none. */
  decoded(index: number, duration: number, sound: () => ClipSound): void;
  /** The word heard `time` seconds into clip `index`. */
  wordAt(index: number, time: number): TimedWord | null;
  /** Seconds into the decoded audio where the word at `char` starts, or null if it isn't decoded yet. */
  timeOf(char: number): number | null;
  /** How much of the segment has been decoded: its characters, and the seconds they take. */
  pace(): { chars: number; seconds: number };
}

// One segment's clips, in the order the player holds them, and where each word
// of the segment is heard in them.
export function createTimeline(segment: string): SpeechTimeline {
  const clips: Clip[] = [];
  let cursor = 0;

  const add = (start: number, end: number, tokens: SpokenToken[] | null) => {
    clips.push({ start, end, tokens, timed: null });
    cursor = Math.max(cursor, end);
  };

  return {
    addSpoken(text, tokens) {
      const said = text.trim();
      while (cursor < segment.length && /\s/.test(segment[cursor])) cursor++;
      const found = said ? segment.indexOf(said, cursor) : -1;
      const start = found >= 0 && found - cursor < 200 ? found : cursor;
      add(start, Math.min(segment.length, start + said.length), tokens.length > 0 ? tokens : null);
    },

    addRange(from, to) {
      add(from, to, null);
    },

    decoded(index, duration, sound) {
      const clip = clips[index];
      if (!clip) return;
      const words = wordsIn(segment, clip.start, clip.end);
      let timed = clip.tokens && timesFromTokens(segment, words, clip.tokens);
      if (!timed) {
        const { span, pauses } = sound();
        timed = estimateWithPauses(segment, words, span, pauses);
      }
      clip.timed = { duration, words: timed };
    },

    wordAt(index, time) {
      const words = clips[index]?.timed?.words;
      return words ? wordAt(words, time) : null;
    },

    timeOf(char) {
      let before = 0;
      for (const clip of clips) {
        if (!clip.timed) return null;
        if (char < clip.end) return before + (lastAtOrBefore(clip.timed.words, (w) => w.start, char)?.at ?? 0);
        before += clip.timed.duration;
      }
      return null;
    },

    pace() {
      let chars = 0;
      let seconds = 0;
      for (const clip of clips) {
        if (!clip.timed) break;
        chars += clip.end - clip.start;
        seconds += clip.timed.duration;
      }
      return { chars, seconds };
    },
  };
}
