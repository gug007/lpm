// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const media = vi.hoisted(() => vi.fn(async (_machine: string): Promise<unknown> => []));
vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : prop === "GalleryMedia" ? media : vi.fn()),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
  }));

import { useGalleryStore } from "./gallery";

const image = (path: string, at: number) => ({ kind: "image", path, at, project: "web" });

beforeEach(() => {
  media.mockReset();
  useGalleryStore.setState({ byMachine: {}, items: [], peers: [], loaded: false, loadedAt: 0 });
});

describe("gallery store", () => {
  it("keeps the lists it has when a read finds nothing new", async () => {
    media.mockResolvedValue([image("/a.png", 1), image("/b.png", 2)]);
    await useGalleryStore.getState().load();
    const first = useGalleryStore.getState().items;
    expect(first.map((i) => i.path)).toEqual(["/b.png", "/a.png"]);

    await useGalleryStore.getState().load();
    expect(useGalleryStore.getState().items).toBe(first);

    media.mockResolvedValue([image("/a.png", 1), image("/b.png", 2), image("/c.png", 3)]);
    await useGalleryStore.getState().load();
    expect(useGalleryStore.getState().items.map((i) => i.path)).toEqual(["/c.png", "/b.png", "/a.png"]);
  });

  it("keeps a paired computer's list when it doesn't answer", async () => {
    useGalleryStore.setState({ peers: [{ slug: "mac" } as never] });
    media.mockImplementation(async (m) => (m ? [image("/@peer-mac/x.png", 5)] : [image("/a.png", 1)]));
    await useGalleryStore.getState().load();
    expect(useGalleryStore.getState().items.map((i) => i.path)).toEqual(["/@peer-mac/x.png", "/a.png"]);

    media.mockImplementation(async (m) => {
      if (m) throw new Error("offline");
      return [image("/a.png", 1)];
    });
    await useGalleryStore.getState().load();
    expect(useGalleryStore.getState().byMachine.mac?.map((i) => i.path)).toEqual(["/@peer-mac/x.png"]);
  });
});
