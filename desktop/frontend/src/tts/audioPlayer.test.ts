import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeSource {
  onended: (() => void) | null;
  offset: number | null;
  stopped: boolean;
  connect(): void;
  disconnect(): void;
  start(when: number, offset: number): void;
  stop(): void;
}

interface FakeContext {
  currentTime: number;
  state: string;
  sampleRate: number;
  destination: object;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  decodeAudioData(data: ArrayBuffer): Promise<{ duration: number }>;
  createBuffer(): { duration: number };
  createBufferSource(): FakeSource;
}

const audio = {
  sources: [] as FakeSource[],
  contexts: [] as FakeContext[],
  // Contexts made while set never start, as WebKit holds an interrupted one.
  stuck: false,
  /** The context made last. */
  get ctx() {
    return audio.contexts[audio.contexts.length - 1];
  },
};

function FakeAudioContext(): FakeContext {
  const ctx: FakeContext = {
    currentTime: 0,
    state: audio.stuck ? "interrupted" : "suspended",
    sampleRate: 1000,
    destination: {},
    resume: () => {
      if (audio.stuck) return new Promise(() => {});
      ctx.state = "running";
      return Promise.resolve();
    },
    suspend: async () => {
      ctx.state = "suspended";
    },
    close: async () => {
      ctx.state = "closed";
    },
    // A clip's first byte is its length in seconds; 255 never finishes decoding.
    decodeAudioData: (data: ArrayBuffer) => {
      const seconds = new Uint8Array(data)[0];
      return seconds === 255 ? new Promise(() => {}) : Promise.resolve({ duration: seconds });
    },
    createBuffer: () => ({ duration: 0 }),
    createBufferSource() {
      const source: FakeSource = {
        onended: null,
        offset: null,
        stopped: false,
        connect() {},
        disconnect() {},
        start(_when, offset) {
          source.offset = offset;
        },
        stop() {
          source.stopped = true;
        },
      };
      audio.sources.push(source);
      return source;
    },
  };
  audio.contexts.push(ctx);
  return ctx;
}

vi.stubGlobal("AudioContext", FakeAudioContext);

import { createTTSPlayer } from "./audioPlayer";

const clip = (seconds: number) => new Uint8Array([seconds]).buffer;
const settle = () => new Promise((r) => setTimeout(r, 0));
const playing = () => audio.sources[audio.sources.length - 1];
const endClip = async () => {
  playing().onended?.();
  await settle();
};

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  audio.sources.length = 0;
  audio.contexts.length = 0;
  audio.stuck = false;
});

describe("createTTSPlayer", () => {
  it("plays clips in order, waiting for more until told there are none", async () => {
    const player = createTTSPlayer();
    const ended = vi.fn();
    player.onEnd(ended);
    player.start();
    player.enqueue(clip(2));
    await settle();
    expect(audio.sources).toHaveLength(1);
    audio.ctx.currentTime = 1.5;
    expect(player.position()).toEqual({ clip: 0, time: 1.5 });

    await endClip();
    expect(audio.sources).toHaveLength(1);
    expect(ended).not.toHaveBeenCalled();
    expect(player.position()).toEqual({ clip: 1, time: 0 });

    player.enqueue(clip(3));
    await settle();
    expect(audio.sources).toHaveLength(2);

    player.finish();
    await endClip();
    expect(ended).toHaveBeenCalledOnce();
    expect(player.position()).toBeNull();
  });

  it("pauses where the voice was and resumes from there", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(5));
    await settle();
    audio.ctx.currentTime = 2;
    player.pause();
    expect(playing().stopped).toBe(true);
    audio.ctx.currentTime = 9;
    expect(player.position()).toEqual({ clip: 0, time: 2 });

    player.resume();
    await settle();
    expect(audio.sources).toHaveLength(2);
    expect(playing().offset).toBe(2);
  });

  it("holds a clip that arrives while paused for when it resumes", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(1));
    await settle();
    await endClip();
    player.pause();
    player.enqueue(clip(2));
    await settle();
    expect(audio.sources).toHaveLength(1);
    player.resume();
    await settle();
    expect(audio.sources).toHaveLength(2);
    expect(player.position()).toEqual({ clip: 1, time: 0 });
  });

  it("seeks across the clips it has decoded", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(2));
    player.enqueue(clip(3));
    await settle();
    player.seekTo(3.5);
    await settle();
    expect(playing().offset).toBe(1.5);
    expect(player.position()).toEqual({ clip: 1, time: 1.5 });
  });

  it("has room for more once little is left to hear, or when stopped", async () => {
    const player = createTTSPlayer();
    const room = vi.fn();
    player.start();
    await player.room();
    player.enqueue(clip(60));
    player.enqueue(clip(80));
    await settle();
    void player.room().then(room);
    await settle();
    expect(room).not.toHaveBeenCalled();
    await endClip();
    expect(room).toHaveBeenCalledOnce();

    player.enqueue(clip(200));
    await settle();
    void player.room().then(room);
    player.stop();
    await settle();
    expect(room).toHaveBeenCalledTimes(2);
  });

  it("lets go of what was heard long ago", async () => {
    const player = createTTSPlayer();
    player.start();
    for (let i = 0; i < 3; i++) player.enqueue(clip(200));
    await settle();
    await endClip();
    expect(player.seekTo(10)).toBe(true);
    player.seekTo(450);
    await settle();
    expect(player.seekTo(10)).toBe(false);
    expect(player.seekTo(210)).toBe(true);
    await settle();
    expect(player.position()).toEqual({ clip: 1, time: 10 });
  });

  it("goes on to the next clip when it's asked for the very end of one", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(2));
    player.enqueue(clip(3));
    await settle();
    player.seekTo(2 - 1e-12);
    await settle();
    expect(player.position()).toEqual({ clip: 1, time: 0 });

    audio.ctx.currentTime = 99;
    player.seekTo(1);
    await settle();
    audio.ctx.currentTime = 101;
    player.pause();
    player.resume();
    await settle();
    expect(player.position()).toEqual({ clip: 1, time: 0 });
  });

  it("allows for the output's delay, back into the clip before", async () => {
    const player = createTTSPlayer(async () => 0.5);
    player.start();
    player.enqueue(clip(2));
    player.enqueue(clip(3));
    await settle();
    expect(player.position()).toEqual({ clip: 0, time: 0 });
    audio.ctx.currentTime = 1.5;
    expect(player.position()).toEqual({ clip: 0, time: 1 });

    await endClip();
    audio.ctx.currentTime = 1.75;
    const { clip: heard, time } = player.position()!;
    expect(heard).toBe(0);
    expect(time).toBeCloseTo(1.75);
    audio.ctx.currentTime = 2.5;
    expect(player.position()).toEqual({ clip: 1, time: 0.5 });
  });

    it("drops clips still decoding when the reading is replaced", async () => {
    const player = createTTSPlayer();
    const decoded = vi.fn();
    player.onDecoded(decoded);
    player.start();
    player.enqueue(clip(2));
    player.start();
    await settle();
    expect(decoded).not.toHaveBeenCalled();
    expect(audio.sources).toHaveLength(0);

    player.enqueue(clip(4));
    await settle();
    expect(decoded).toHaveBeenCalledWith(0, { duration: 4 });
  });

  it("plays each reading through an output of its own, closed when it ends", async () => {
    const player = createTTSPlayer();
    const ended = vi.fn();
    player.onEnd(ended);
    player.start();
    player.enqueue(clip(1));
    await settle();
    const first = audio.ctx;
    expect(first.state).toBe("running");

    player.start();
    player.enqueue(clip(1));
    await settle();
    expect(audio.contexts).toHaveLength(2);
    expect(first.state).toBe("closed");

    player.finish();
    await endClip();
    expect(ended).toHaveBeenCalledOnce();
    expect(audio.ctx.state).toBe("closed");
  });

  it("lets the output sleep while paused and goes on through a new one", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(5));
    await settle();
    const before = audio.ctx;
    before.currentTime = 2;
    player.pause();
    await settle();
    expect(before.state).toBe("suspended");

    player.resume();
    await settle();
    expect(before.state).toBe("closed");
    expect(audio.contexts).toHaveLength(2);
    expect(audio.ctx.state).toBe("running");
    expect(playing().offset).toBe(2);
  });

  it("moves to a new output where the voice was when the device changes", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(2));
    player.enqueue(clip(5));
    await settle();
    await endClip();
    const before = audio.ctx;
    before.currentTime = 3;
    const old = playing();

    player.reroute();
    await settle();
    expect(old.stopped).toBe(true);
    expect(before.state).toBe("closed");
    expect(audio.contexts).toHaveLength(2);
    expect(playing().offset).toBe(3);
    expect(player.position()).toEqual({ clip: 1, time: 3 });
  });

  it("drops the reading with an error, not a silent one, when no output will start", async () => {
    vi.useFakeTimers();
    audio.stuck = true;
    const player = createTTSPlayer();
    const failed = vi.fn();
    player.onError(failed);
    player.start();
    player.enqueue(clip(2));
    await vi.advanceTimersByTimeAsync(4000);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(failed).toHaveBeenCalledOnce();
    expect(audio.sources).toHaveLength(0);
    expect(player.position()).toBeNull();
  });

  it("doesn't let a clip that never decodes hold up the next reading", async () => {
    const player = createTTSPlayer();
    player.start();
    player.enqueue(clip(255));
    await settle();
    player.start();
    player.enqueue(clip(2));
    await settle();
    expect(audio.sources).toHaveLength(1);
  });
});
