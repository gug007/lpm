import { beforeEach, describe, expect, it, vi } from "vitest";

interface FakeSource {
  onended: (() => void) | null;
  offset: number | null;
  stopped: boolean;
  connect(): void;
  disconnect(): void;
  start(when: number, offset: number): void;
  stop(): void;
}

const audio = vi.hoisted(() => {
  const sources: FakeSource[] = [];
  const ctx = {
    currentTime: 0,
    state: "running",
    sampleRate: 1000,
    destination: {},
    resume: async () => {},
    // A clip's first byte is its length in seconds.
    decodeAudioData: async (data: ArrayBuffer) => ({ duration: new Uint8Array(data)[0] }),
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
      sources.push(source);
      return source;
    },
  };
  return { ctx, sources };
});

vi.mock("../sounds", () => ({ getAudioCtx: () => audio.ctx }));

import { createTTSPlayer } from "./audioPlayer";

const clip = (seconds: number) => new Uint8Array([seconds]).buffer;
const settle = () => new Promise((r) => setTimeout(r, 0));
const playing = () => audio.sources[audio.sources.length - 1];
const endClip = async () => {
  playing().onended?.();
  await settle();
};

beforeEach(() => {
  audio.sources.length = 0;
  audio.ctx.currentTime = 0;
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

  it("allows for the output's delay, back into the clip before", async () => {
    const player = createTTSPlayer();
    player.setDelay(0.5);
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
});
