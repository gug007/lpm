// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { forgetVideoPlaces, keepVideoPlace, videoPlace } from "./videoPlace";

describe("where a video was left", () => {
  beforeEach(() => {
    localStorage.clear();
    forgetVideoPlaces();
  });

  it("is kept past a restart, until the video is seen to its end", () => {
    keepVideoPlace("/v/a.mp4", 17, 48, true);
    forgetVideoPlaces();
    expect(videoPlace("/v/a.mp4")).toBe(17);
    expect(videoPlace("/v/b.mp4")).toBe(0);
    keepVideoPlace("/v/a.mp4", 48, 48, true);
    forgetVideoPlaces();
    expect(videoPlace("/v/a.mp4")).toBe(0);
  });

  it("isn't partway a moment after it starts", () => {
    keepVideoPlace("/v/a.mp4", 2, 48, true);
    expect(videoPlace("/v/a.mp4")).toBe(0);
  });

  it("is saved now and then while it plays, and as it stops", () => {
    const saved = () => JSON.parse(localStorage.getItem("lpm:video-places:v1") ?? "[]")[0]?.[1];
    keepVideoPlace("/v/a.mp4", 3, 48);
    keepVideoPlace("/v/a.mp4", 7.75, 48);
    expect(saved()).toBe(3);
    keepVideoPlace("/v/a.mp4", 8, 48);
    expect(saved()).toBe(8);
    keepVideoPlace("/v/a.mp4", 9, 48, true);
    expect(saved()).toBe(9);
  });
});
