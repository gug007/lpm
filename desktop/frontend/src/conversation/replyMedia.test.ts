import { describe, expect, it } from "vitest";
import { aspectOf, replyMedia } from "./replyMedia";
import type { ReplyMedia } from "./types";

const same = (path: string) => path;

describe("replyMedia", () => {
  it("puts what lpm made above the words and the rest under them, each file once", () => {
    const hero: ReplyMedia = { path: "/p/hero.png", kind: "image", made: true };
    const shot: ReplyMedia = { path: "/p/shot.png", kind: "image" };
    const video: ReplyMedia = { path: "/v/a.mp4", kind: "video", made: true };
    const sound: ReplyMedia = { path: "/p/welcome.mp3", kind: "audio", made: true };
    const { made, sounds, named } = replyMedia([shot, hero, hero, sound, video], same);
    expect(sounds.map((m) => m.path)).toEqual(["/p/welcome.mp3"]);
    expect(made.map((m) => m.path)).toEqual(["/p/hero.png", "/v/a.mp4"]);
    expect(named.map((m) => m.path)).toEqual(["/p/shot.png"]);
  });

  it("keeps a file named twice as it was last written, in its first place", () => {
    const shot: ReplyMedia = { path: "/p/shot.png", kind: "image", version: 1, height: 10 };
    const other: ReplyMedia = { path: "/p/two.png", kind: "image", version: 5 };
    expect(replyMedia([shot, other, { ...shot, version: 2, height: 20 }, shot], same).named).toEqual([
      { ...shot, version: 2, height: 20 },
      other,
    ]);
  });

  it("reads each file and its still from where this window reaches them", () => {
    const video: ReplyMedia = { path: "/v/a.mp4", kind: "video", made: true, poster: "/v/thumbnail.jpg" };
    const { made } = replyMedia([video], (path) => `/@peer-mini${path}`);
    expect(made[0]).toMatchObject({ path: "/@peer-mini/v/a.mp4", poster: "/@peer-mini/v/thumbnail.jpg" });
  });

  it("has nothing for a reply without files", () => {
    expect(replyMedia([], same)).toEqual({ made: [], sounds: [], named: [] });
  });

  it("keeps a picture's shape, and a fallback until its size is known", () => {
    expect(aspectOf({ path: "a.png", kind: "image", width: 1536, height: 1024 })).toBe(1.5);
    expect(aspectOf({ path: "a.png", kind: "image" }, 0.75)).toBe(0.75);
  });
});
