import { describe, expect, it } from "vitest";
import {
  chapterAt,
  freshItems,
  gallerySections,
  itemAspect,
  itemLabel,
  kindCounts,
  matchesGallery,
  parseGalleryItems,
  projectCounts,
  sectionOf,
  thumbPath,
  type GalleryItem,
} from "./galleryModel";

function item(over: Partial<GalleryItem> = {}): GalleryItem {
  return {
    kind: "image",
    path: "/work/web/generated/hero.png",
    at: 0,
    title: "",
    prompt: "A fox waving hello",
    project: "web",
    agent: "claude",
    model: "Nano Banana Pro",
    cents: 13,
    bytes: 1024,
    width: null,
    height: null,
    duration: null,
    poster: null,
    captions: null,
    chapters: [],
    ...over,
  };
}

// Wednesday, December 2 2026, 3 PM local time.
const NOW = new Date(2026, 11, 2, 15, 0, 0);
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime() / 1000;

describe("parseGalleryItems", () => {
  it("keeps well-formed items and fills what's missing", () => {
    const items = parseGalleryItems([
      { kind: "video", path: "/m/tour/tour.mp4", at: 5, title: "Tour", duration: 63.8, chapters: [{ at: 0, title: "Intro" }, { at: 3 }] },
      { kind: "speech", path: "/m/hi.mp3" },
      { kind: "image" },
      null,
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "video", title: "Tour", duration: 63.8, poster: null, project: "" });
    expect(items[0].chapters).toEqual([{ at: 0, title: "Intro" }]);
    expect(parseGalleryItems(null)).toEqual([]);
  });
});

describe("labels", () => {
  it("names a video by its title and an image by its file", () => {
    expect(itemLabel(item())).toBe("hero.png");
    expect(itemLabel(item({ kind: "video", title: "Switching plans", path: "/m/a/a.mp4" }))).toBe("Switching plans");
    expect(itemLabel(item({ path: "/@peer-mac/Users/me/pic.jpg" }))).toBe("pic.jpg");
  });

  it("stands an image for itself and a video for its thumbnail", () => {
    expect(thumbPath(item())).toBe("/work/web/generated/hero.png");
    expect(thumbPath(item({ kind: "video", poster: "/m/a/thumbnail.jpg" }))).toBe("/m/a/thumbnail.jpg");
    expect(thumbPath(item({ kind: "video" }))).toBeNull();
  });

  it("keeps a tile's shape within what a row can hold", () => {
    expect(itemAspect(item())).toBe(1);
    expect(itemAspect(item({ kind: "video" }))).toBeCloseTo(16 / 9);
    expect(itemAspect(item({ width: 1600, height: 900 }))).toBeCloseTo(16 / 9);
    expect(itemAspect(item(), 10)).toBe(2.4);
    expect(itemAspect(item(), 0.1)).toBe(0.5);
  });
});

describe("search and counts", () => {
  const label = (name: string) => (name === "web" ? "Website" : name);

  it("looks through prompts, titles, files and project names", () => {
    expect(matchesGallery(item(), "fox", label)).toBe(true);
    expect(matchesGallery(item(), "HERO", label)).toBe(true);
    expect(matchesGallery(item(), "website", label)).toBe(true);
    expect(matchesGallery(item({ kind: "video", title: "Billing tour" }), "billing", label)).toBe(true);
    expect(matchesGallery(item(), "invoice", label)).toBe(false);
    expect(matchesGallery(item(), "  ", label)).toBe(true);
  });

  it("finds the words in any order, wherever each one is", () => {
    const sunset = item({ prompt: "A warm sunset over rolling purple hills", path: "/w/hills-01.png" });
    expect(matchesGallery(sunset, "purple sunset", label)).toBe(true);
    expect(matchesGallery(sunset, "website sunset 01", label)).toBe(true);
    expect(matchesGallery(sunset, "sunset over  rolling", label)).toBe(true);
    expect(matchesGallery(sunset, "purple sunrise", label)).toBe(false);
  });

  it("counts kinds and the projects that made something", () => {
    const items = [item(), item({ kind: "video" }), item({ project: "api" }), item({ project: "" })];
    expect(kindCounts(items)).toEqual({ all: 4, image: 3, video: 1 });
    expect(projectCounts(items)).toEqual([
      { project: "web", count: 2 },
      { project: "api", count: 1 },
    ]);
  });
});

describe("sections", () => {
  it("groups by day, then week, then month", () => {
    expect(sectionOf(at(2026, 11, 2, 9), NOW).title).toBe("Today");
    expect(sectionOf(at(2026, 11, 1), NOW).title).toBe("Yesterday");
    expect(sectionOf(at(2026, 10, 30), NOW).title).toBe("Earlier this week");
    expect(sectionOf(at(2026, 10, 29), NOW).title).toBe("Last week");
    expect(sectionOf(at(2026, 10, 23), NOW).title).toBe("Last week");
    expect(sectionOf(at(2026, 10, 22), NOW).key).toBe("2026-10");
    expect(sectionOf(at(2025, 4, 3), NOW).key).toBe("2025-4");
  });

  it("puts items that share a section together, in order", () => {
    const sections = gallerySections(
      [item({ at: at(2026, 11, 2) }), item({ at: at(2026, 11, 2, 8) }), item({ at: at(2026, 11, 1) })],
      NOW,
    );
    expect(sections.map((s) => [s.key, s.items.length])).toEqual([
      ["today", 2],
      ["yesterday", 1],
    ]);
  });
});

describe("freshItems", () => {
  it("is what just appeared and was just made, newest first", () => {
    const known = new Set(["/a.png"]);
    const items = [
      item({ path: "/a.png", at: 990 }),
      item({ path: "/b.png", at: 950 }),
      item({ path: "/c.png", at: 999 }),
      item({ path: "/old.png", at: 100 }),
    ];
    expect(freshItems(known, items, 1000).map((i) => i.path)).toEqual(["/c.png", "/b.png"]);
  });
});

describe("chapterAt", () => {
  it("finds the chapter a time is in", () => {
    const chapters = [{ at: 0 }, { at: 12 }, { at: 40 }];
    expect(chapterAt(chapters, 0)).toBe(0);
    expect(chapterAt(chapters, 12)).toBe(1);
    expect(chapterAt(chapters, 61)).toBe(2);
  });
});
