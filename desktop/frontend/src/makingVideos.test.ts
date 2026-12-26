import { describe, expect, it } from "vitest";
import { isUnopened, newlyEnded, parseMakingVideos, sidebarVideos, type MakingVideo } from "./makingVideos";

const video = (id: string, stage: MakingVideo["stage"] = "making", extra: Partial<MakingVideo> = {}): MakingVideo => ({
  id,
  project: "web",
  title: id,
  stage,
  step: 1,
  startedAt: 1,
  answer: false,
  ...extra,
});
const ids = (videos: MakingVideo[]) => videos.map((v) => v.id);

describe("videos being made", () => {
  it("are read from what a computer answers, without the ones that make no sense", () => {
    const [read, ...others] = parseMakingVideos([
      { id: "/m/a", project: "web", title: "A", stage: "making", step: 3, startedAt: 5, now: { label: "Rendering the video", percent: 62 } },
      { id: "/m/b", project: "", stage: "making" },
      { id: "/m/c", project: "web", stage: "paused" },
      null,
    ]);
    expect(others).toEqual([]);
    expect(read).toMatchObject({ id: "/m/a", step: 3, now: { label: "Rendering the video", percent: 62 }, answer: false });
    expect(parseMakingVideos(null)).toEqual([]);
  });

  it("list three to a project, the ended ones first", () => {
    const { shown, rest } = sidebarVideos([video("a"), video("b"), video("c"), video("d", "failed"), video("e")]);
    expect(ids(shown)).toEqual(["d", "a", "b"]);
    expect(ids(rest)).toEqual(["c", "e"]);
  });

  it("stay after they end until opened, a finished one also until the Gallery is", () => {
    const ready = video("r", "ready", { endedAt: 10_000 });
    const failed = video("f", "failed", { endedAt: 10_000 });
    const none = new Set<string>();
    expect(isUnopened(ready, none, 9)).toBe(true);
    expect(isUnopened(ready, none, 11)).toBe(false);
    expect(isUnopened(failed, none, 11)).toBe(true);
    expect(isUnopened(failed, new Set(["f"]), 0)).toBe(false);
    expect(isUnopened(video("m"), none, 0)).toBe(false);
  });

  it("are news once they end, not when first read as ended", () => {
    const next = [video("a", "ready"), video("b", "failed"), video("c", "failed"), video("d")];
    expect(ids(newlyEnded([video("a"), video("b"), video("d")], next))).toEqual(["a", "b"]);
  });
});
