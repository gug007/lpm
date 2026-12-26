import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => vi.fn());
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ projects: [] }) } }));
vi.mock("../store/gallery", () => ({ openGalleryView: vi.fn() }));
vi.mock("../components/ProjectNameDisplay", () => ({ tabHomeName: (name: string) => name }));

import type { GalleryItem } from "./galleryModel";
import { announceFresh } from "./galleryNews";

const item = (kind: "image" | "video", title: string) => ({ kind, title, path: `/${title}.mp4`, project: "web" }) as GalleryItem;
let at = 0;

beforeEach(() => {
  toast.mockReset();
  at += 10 * 60_000;
});

describe("what's new in the Gallery", () => {
  it("joins the videos that come within a minute into one toast", () => {
    announceFresh([item("video", "One")], at);
    announceFresh([item("video", "Two")], at + 20_000);
    announceFresh([item("video", "Three")], at + 70_000);
    expect(toast.mock.calls.map(([title]) => title)).toEqual(["Video ready", "2 videos are ready", "3 videos are ready"]);
    expect(new Set(toast.mock.calls.map(([, options]) => options.id)).size).toBe(1);
    expect(toast.mock.calls[2][1].description).toBe("Three · web");
  });

  it("starts over after a quiet minute, and names a mix as what it is", () => {
    announceFresh([item("video", "One")], at);
    announceFresh([item("image", "a"), item("video", "Two")], at + 61_000);
    expect(toast.mock.calls.map(([title]) => title)).toEqual(["Video ready", "2 new in the Gallery"]);
    announceFresh([], at + 62_000);
    expect(toast).toHaveBeenCalledTimes(2);
  });
});
