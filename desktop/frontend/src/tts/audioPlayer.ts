import { getAudioCtx } from "../sounds";

export interface TTSPlayer {
  /** Begin a reading whose audio is still to come, clip by clip through `enqueue`. */
  start(): void;
  enqueue(audioData: ArrayBuffer): void;
  /** No more clips are coming: the reading ends with the last one. */
  finish(): void;
  pause(): void;
  resume(): void;
  stop(): void;
  /** Seconds from the start of the first clip, within what has been decoded. */
  seekTo(seconds: number): void;
  /** The clip being heard and how far into it, or null when nothing is being read. */
  position(): { clip: number; time: number } | null;
  /** Seconds the output device takes to sound what's played, which `position` allows for. */
  setDelay(seconds: number): void;
  /** Each clip once decoded, by its index in the reading. */
  onDecoded(cb: (clip: number, audio: AudioBuffer) => void): void;
  onEnd(cb: () => void): void;
}

// Plays a reading's clips back to back as they arrive. A clip is decoded as soon
// as it's handed over, so its length is known before it plays; when the voice
// catches up with the engine it waits for the next clip rather than ending,
// until `finish` says there are no more.
export function createTTSPlayer(): TTSPlayer {
  const clips: AudioBuffer[] = [];
  let decoding: Promise<void> = Promise.resolve();
  let pending = 0;
  let more = false;
  let active = false;
  let paused = false;
  // Bumped by stop: decodes for an earlier reading are dropped.
  let reading = 0;
  // Bumped whenever playback jumps or halts: an earlier loop stops there.
  let run = 0;
  let wake: (() => void) | null = null;
  let source: AudioBufferSourceNode | null = null;
  let clip = 0;
  let offset = 0;
  let startedAt = 0;
  let delay = 0;
  let decodedCb: ((clip: number, audio: AudioBuffer) => void) | null = null;
  let endCb: (() => void) | null = null;

  function nudge() {
    const w = wake;
    wake = null;
    w?.();
  }

  function stopSource() {
    if (!source) return;
    source.onended = null;
    try {
      source.stop();
    } catch {
      /* never started */
    }
    source.disconnect();
    source = null;
  }

  function heard(): number {
    if (!source) return offset;
    const length = clips[clip]?.duration ?? 0;
    return Math.min(length, offset + getAudioCtx().currentTime - startedAt);
  }

  function playClip(index: number, from: number): Promise<void> {
    const ctx = getAudioCtx();
    const buffer = clips[index];
    return new Promise((resolve) => {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(ctx.destination);
      node.onended = () => {
        node.disconnect();
        if (source === node) {
          source = null;
          offset = buffer.duration;
        }
        resolve();
      };
      source = node;
      startedAt = ctx.currentTime;
      node.start(0, Math.min(from, buffer.duration));
    });
  }

  function stop() {
    reading++;
    run++;
    active = false;
    paused = false;
    more = false;
    pending = 0;
    stopSource();
    clips.length = 0;
    clip = 0;
    offset = 0;
    nudge();
  }

  async function playFrom(index: number, from: number) {
    const mine = ++run;
    stopSource();
    const live = () => mine === run && active && !paused;
    const ctx = getAudioCtx();
    if (ctx.state === "suspended") await ctx.resume();
    for (let at = index, start = from; live(); at++, start = 0) {
      clip = at;
      offset = start;
      while (live() && at >= clips.length) {
        if (pending === 0 && !more) {
          active = false;
          endCb?.();
          return;
        }
        await new Promise<void>((r) => (wake = r));
      }
      if (!live()) return;
      await playClip(at, start);
    }
  }

  return {
    start() {
      stop();
      active = true;
      more = true;
      void playFrom(0, 0);
    },

    enqueue(audioData) {
      if (!active) return;
      const mine = reading;
      pending++;
      decoding = decoding.then(async () => {
        const ctx = getAudioCtx();
        let audio: AudioBuffer;
        try {
          audio = await ctx.decodeAudioData(audioData);
        } catch {
          // A silent stand-in keeps every later clip at its index.
          audio = ctx.createBuffer(1, 1, ctx.sampleRate);
        }
        if (mine !== reading) return;
        pending--;
        clips.push(audio);
        decodedCb?.(clips.length - 1, audio);
        nudge();
      });
    },

    finish() {
      more = false;
      nudge();
    },

    pause() {
      if (!active || paused) return;
      offset = heard();
      paused = true;
      run++;
      stopSource();
      nudge();
    },

    resume() {
      if (!active || !paused) return;
      paused = false;
      void playFrom(clip, offset);
    },

    stop,

    seekTo(seconds) {
      if (!active || clips.length === 0) return;
      let rest = Math.max(0, seconds);
      let index = 0;
      while (index < clips.length - 1 && rest >= clips[index].duration) {
        rest -= clips[index].duration;
        index++;
      }
      paused = false;
      void playFrom(index, Math.min(rest, clips[index].duration));
    },

    // Behind what's being played by the output's delay: at the start of a clip
    // the end of the one before it is still being heard.
    position() {
      if (!active) return null;
      let at = clip;
      let time = heard() - (paused || !source ? 0 : delay + (getAudioCtx().outputLatency || 0));
      while (time < 0 && at > 0) {
        at--;
        time += clips[at].duration;
      }
      return { clip: at, time: Math.max(0, time) };
    },

    setDelay(seconds) {
      delay = Math.max(0, seconds);
    },

    onDecoded(cb) {
      decodedCb = cb;
    },

    onEnd(cb) {
      endCb = cb;
    },
  };
}
