import { describe, expect, it } from "vitest";
import { doingLabel, parseVideoNow, progressDetail, progressTag, videoShare, type VideoInProgress } from "./videoProgress";

const NOW = 1_800_000_000_000;
const video = (step: number, now?: { label: string; percent?: number; endsAt?: number }): VideoInProgress => ({
  stage: "making",
  step,
  startedAt: NOW - 3 * 60_000,
  now,
});
const rendering = video(3, { label: "Rendering the video", percent: 62, endsAt: NOW + 118_000 });

describe("a video's progress", () => {
  it("says the step, its share and when the video is ready", () => {
    expect(doingLabel(rendering)).toBe("Rendering the video");
    expect(progressDetail(rendering, NOW)).toBe("62% · about 2 min left");
    expect(progressDetail(rendering, NOW, true)).toBe("62% · 2 min left");
    expect(progressTag(rendering, NOW)).toBe("2 min left");
    expect(videoShare(rendering)).toBeCloseTo(0.905);
  });

  it("counts down between two reports", () => {
    expect(progressDetail(rendering, NOW + 80_000)).toBe("62% · under a minute left");
    expect(progressDetail(rendering, NOW + 200_000)).toBe("62% · almost done");
    expect(progressTag(rendering, NOW + 80_000)).toBe("under 1 min");
  });

  it("gives earlier steps their share and no time", () => {
    const voice = video(1, { label: "Recording the voice", percent: 40 });
    expect(progressDetail(voice, NOW)).toBe("40%");
    expect(progressTag(voice, NOW)).toBe("voice 40%");
    expect(progressTag(video(2, { label: "Trying the steps", percent: 55 }), NOW)).toBe("trying 55%");
  });

  it("says how long it has been where nothing is measured", () => {
    expect(doingLabel(video(0))).toBe("Writing the script");
    expect(progressDetail(video(0), NOW)).toBe("3 min");
    expect(progressTag(video(0), NOW)).toBe("script");
    expect(videoShare(video(1))).toBe(0.375);
    const checking = video(3, { label: "Checking the video", percent: 100 });
    expect(progressDetail(checking, NOW)).toBe("3 min");
    expect(videoShare(checking)).toBe(1);
  });

  it("reads only what a computer really said", () => {
    expect(parseVideoNow({ label: "Recording the voice", percent: "40" })).toEqual({ label: "Recording the voice" });
    expect(parseVideoNow({ percent: 40 })).toBeUndefined();
    expect(parseVideoNow(null)).toBeUndefined();
  });
});
