export interface TTSPlayer {
  /** Begin a reading whose audio is still to come, clip by clip through `enqueue`. */
  start(): void;
  enqueue(audioData: ArrayBuffer): void;
  /** No more clips are coming: the reading ends with the last one. */
  finish(): void;
  pause(): void;
  resume(): void;
  stop(): void;
  /** Seconds from the start of the first clip, within what has been decoded.
   *  False when that audio is gone: what was heard long ago is let go of. */
  seekTo(seconds: number): boolean;
  /** Goes on from the same place through a new output, for when the output device changed. */
  reroute(): void;
  /** Settles once the voice is getting near the end of what was handed over, or is stopped. */
  room(): Promise<void>;
  /** The clip being heard and how far into it, allowing for the output's delay; null when nothing is being read. */
  position(): { clip: number; time: number } | null;
  /** Each clip once decoded, by its index in the reading. */
  onDecoded(cb: (clip: number, audio: AudioBuffer) => void): void;
  onEnd(cb: () => void): void;
  /** The reading was dropped because no audio output would start. */
  onError(cb: (message: string) => void): void;
}

// How long an output gets to start before the reading gives up on it.
const START_MS = 5000;

// An engine is asked for more once less than this is left to hear, so a long text
// stopped early hasn't all been synthesized (and, with a cloud voice, paid for).
// A new Kokoro takes a few seconds to load before it speaks, well within it.
const AHEAD_SECONDS = 90;

// Audio heard longer ago than this is let go of: an hour of it takes hundreds of
// megabytes. Going back further has the engine read it again.
const KEEP_SECONDS = 300;

// Plays a reading's clips back to back as they arrive. A clip is decoded as soon
// as it's handed over, so its length is known before it plays; when the voice
// catches up with the engine it waits for the next clip rather than ending,
// until `finish` says there are no more.
//
// Every reading, and every return from a pause, plays through an AudioContext of
// its own, closed when the reading ends. WebKit gives each context its own
// output unit, and one that lived through the output device changing (AirPods
// connecting or moving to another device) can go on playing where nobody hears
// it: its clock runs and the page can't tell. A new context plays to the device
// in use now, and none is left running, and waking the hardware, between readings.
//
// `outputDelay` says how many seconds the output device takes to sound what's
// played. It's asked for each output: headphones may have gone on since the last.
export function createTTSPlayer(outputDelay: () => Promise<number> = async () => 0): TTSPlayer {
  // Its audio is null once let go of; its length stays, for the places of the ones after it.
  const clips: { audio: AudioBuffer | null; seconds: number }[] = [];
  let ctx: AudioContext | null = null;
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
  let roomFor: (() => void) | null = null;
  let source: AudioBufferSourceNode | null = null;
  let clip = 0;
  let offset = 0;
  let startedAt = 0;
  let delay = 0;
  let decodedCb: ((clip: number, audio: AudioBuffer) => void) | null = null;
  let endCb: (() => void) | null = null;
  let errorCb: ((message: string) => void) | null = null;

  function nudge() {
    const w = wake;
    wake = null;
    w?.();
  }

  function ahead(): number {
    return clips.slice(clip).reduce((left, { seconds }) => left + seconds, -heard());
  }

  function makeRoom() {
    if (!roomFor || ahead() >= AHEAD_SECONDS) return;
    roomFor();
    roomFor = null;
  }

  function output(): AudioContext {
    if (!ctx) {
      ctx = new AudioContext();
      outputDelay().then(
        (seconds) => (delay = Math.max(0, Number(seconds) || 0)),
        () => {},
      );
    }
    return ctx;
  }

  // A clip still decoding on the closed context decodes all the same.
  function closeOutput() {
    const old = ctx;
    ctx = null;
    void old?.close().catch(() => {});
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
    if (!source || !ctx) return offset;
    return Math.min(clips[clip]?.seconds ?? 0, offset + ctx.currentTime - startedAt);
  }

  // WebKit leaves resume() unsettled for as long as it holds a context
  // interrupted, so it's given a while rather than awaited.
  function started(out: AudioContext): Promise<boolean> {
    if (out.state === "running") return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), START_MS);
      out
        .resume()
        .then(() => true, () => false)
        .then((ok) => {
          clearTimeout(timer);
          resolve(ok);
        });
    });
  }

  function forgetOld(playing: number) {
    let since = 0;
    for (let i = playing - 1; i >= 0 && clips[i].audio; i--) {
      since += clips[i].seconds;
      if (since > KEEP_SECONDS) clips[i].audio = null;
    }
  }

  function playClip(out: AudioContext, index: number, from: number): Promise<void> {
    const buffer = clips[index].audio;
    // WebKit never says that one started less than a frame from its end has ended.
    if (!buffer || buffer.duration - from < 1 / out.sampleRate) return Promise.resolve();
    return new Promise((resolve) => {
      const node = out.createBufferSource();
      node.buffer = buffer;
      node.connect(out.destination);
      node.onended = () => {
        node.disconnect();
        if (source === node) {
          source = null;
          offset = buffer.duration;
        }
        resolve();
      };
      source = node;
      startedAt = out.currentTime;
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
    // A decode that never settles holds up only the reading it was for.
    decoding = Promise.resolve();
    stopSource();
    closeOutput();
    clips.length = 0;
    clip = 0;
    offset = 0;
    nudge();
    makeRoom();
  }

  async function playFrom(index: number, from: number) {
    const mine = ++run;
    stopSource();
    const live = () => mine === run && active && !paused;
    // One that isn't running, as a pause leaves it, is replaced: the device may
    // have changed since it was opened.
    if (ctx?.state !== "running") closeOutput();
    const out = output();
    if (!(await started(out))) {
      if (live()) {
        stop();
        errorCb?.("the audio output didn't start");
      }
      return;
    }
    for (let at = index, start = from; live(); at++, start = 0) {
      clip = at;
      offset = start;
      while (live() && at >= clips.length) {
        if (pending === 0 && !more) {
          stop();
          endCb?.();
          return;
        }
        await new Promise<void>((r) => (wake = r));
      }
      if (!live()) return;
      forgetOld(at);
      makeRoom();
      await playClip(out, at, start);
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
        if (mine !== reading) return;
        const decoder = output();
        let audio: AudioBuffer;
        try {
          audio = await decoder.decodeAudioData(audioData);
        } catch {
          // A silent stand-in keeps every later clip at its index.
          audio = decoder.createBuffer(1, 1, decoder.sampleRate);
        }
        if (mine !== reading) return;
        pending--;
        clips.push({ audio, seconds: audio.duration });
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
      // Lets the output sleep; clips that arrive meanwhile still decode on it.
      void ctx?.suspend().catch(() => {});
      nudge();
    },

    resume() {
      if (!active || !paused) return;
      paused = false;
      void playFrom(clip, offset);
    },

    stop,

    seekTo(seconds) {
      if (!active || clips.length === 0) return false;
      let rest = Math.max(0, seconds);
      let index = 0;
      while (index < clips.length - 1 && rest >= clips[index].seconds) {
        rest -= clips[index].seconds;
        index++;
      }
      if (!clips[index].audio) return false;
      paused = false;
      void playFrom(index, Math.min(rest, clips[index].seconds));
      return true;
    },

    reroute() {
      if (!active || paused) return;
      offset = heard();
      stopSource();
      closeOutput();
      void playFrom(clip, offset);
    },

    room() {
      return ahead() < AHEAD_SECONDS ? Promise.resolve() : new Promise((go) => (roomFor = go));
    },

    // Behind what's being played by the output's delay: at the start of a clip
    // the end of the one before it is still being heard.
    position() {
      if (!active) return null;
      let at = clip;
      let time = heard() - (paused || !source ? 0 : delay + (ctx?.outputLatency || 0));
      while (time < 0 && at > 0) {
        at--;
        time += clips[at].seconds;
      }
      return { clip: at, time: Math.max(0, time) };
    },

    onDecoded(cb) {
      decodedCb = cb;
    },

    onEnd(cb) {
      endCb = cb;
    },

    onError(cb) {
      errorCb = cb;
    },
  };
}
