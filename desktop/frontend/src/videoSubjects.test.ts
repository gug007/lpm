import { describe, expect, it } from "vitest";
import { DEFAULT_VIDEO_SUBJECT, videoSubjects } from "./videoSubjects";

const ids = (ctx: Parameters<typeof videoSubjects>[0]) => videoSubjects(ctx).map((s) => s.id);

describe("videoSubjects", () => {
  it("offers only what applies to the project right now", () => {
    expect(ids({ gitRepo: false, changed: 0, appRunning: false })).toEqual(["recap", "project"]);
    expect(ids({ gitRepo: true, changed: 0, appRunning: false })).toEqual(["recap", "commit", "project"]);
    expect(ids({ gitRepo: true, changed: 3, appRunning: true })).toEqual(["recap", "changes", "commit", "project", "demo"]);
  });

  it("counts the uncommitted files", () => {
    const changes = (n: number) => videoSubjects({ gitRepo: true, changed: n, appRunning: false }).find((s) => s.id === "changes");
    expect(changes(1)?.description).toBe("1 uncommitted file");
    expect(changes(3)?.description).toBe("3 uncommitted files");
  });

  it("always has the recap that an empty Send asks for, first", () => {
    expect(videoSubjects({ gitRepo: false, changed: 0, appRunning: false })[0].id).toBe(DEFAULT_VIDEO_SUBJECT);
  });
});
