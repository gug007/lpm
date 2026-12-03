import { describe, expect, it } from "vitest";
import { aspectOf, replyMedia } from "./replyMedia";
import type { ReplyMedia } from "./types";

const same = (path: string) => path;

describe("replyMedia", () => {
  it("puts what lpm made above the words and the rest under them, each file once", () => {
    const hero: ReplyMedia = { path: "/p/hero.png", kind: "image", made: true };
    const shot: ReplyMedia = { path: "/p/shot.png", kind: "image" };
    const video: ReplyMedia = { path: "/v/a.mp4", kind: "video", made: true };
    const { made, named } = replyMedia([shot, hero, hero, video], same);
    expect(made.map((m) => m.path)).toEqual(["/p/hero.png", "/v/a.mp4"]);
    expect(named.map((m) => m.path)).toEqual(["/p/shot.png"]);
  });

  it("reads each file and its still from where this window reaches them", () => {
    const video: ReplyMedia = { path: "/v/a.mp4", kind: "video", made: true, poster: "/v/thumbnail.jpg" };
    const { made } = replyMedia([video], (path) => `/@peer-mini${path}`);
    expect(made[0]).toMatchObject({ path: "/@peer-mini/v/a.mp4", poster: "/@peer-mini/v/thumbnail.jpg" });
  });

  it("has nothing for a reply without files", () => {
    expect(replyMedia([], same)).toEqual({ made: [], named: [] });
  });

  it("keeps a picture's shape, and a fallback until its size is known", () => {
    expect(aspectOf({ path: "a.png", kind: "image", width: 1536, height: 1024 })).toBe(1.5);
    expect(aspectOf({ path: "a.png", kind: "image" }, 0.75)).toBe(0.75);
  });
});
