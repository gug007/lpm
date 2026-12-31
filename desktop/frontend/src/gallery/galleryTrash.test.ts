// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  trash: vi.fn(async (_path: string) => {}),
  media: vi.fn(async (_machine: string): Promise<unknown> => []),
  shown: null as null | { title: string; onUndo: () => void; onFinalize: () => void },
  error: vi.fn(),
}));
vi.mock("../../bridge/commands", () => ({
  GalleryTrash: calls.trash,
  GalleryMedia: calls.media,
  FocusMainWindow: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({}) } }));
vi.mock("../components/UndoCloseToast", () => ({ showUndoCloseToast: (opts: never) => (calls.shown = opts) }));
// As the toast does: letting it go settles what it was about.
vi.mock("../notifications/toast", () => ({
  toast: Object.assign(vi.fn(), { error: calls.error, dismiss: () => calls.shown?.onFinalize() }),
}));

import { useGalleryStore } from "../store/gallery";
import { trashGalleryItem, trashGalleryItems } from "./galleryTrash";

const raw = (path: string, at: number) => ({ kind: "image", path, at, project: "web" });
const listed = () => useGalleryStore.getState().items.map((i) => i.path);

beforeEach(async () => {
  calls.trash.mockReset().mockResolvedValue(undefined);
  calls.error.mockReset();
  calls.media.mockReset().mockResolvedValue([raw("/a.png", 1), raw("/b.png", 2), raw("/c.png", 3)]);
  await useGalleryStore.getState().load();
});

describe("trashing a Gallery file", () => {
  it("hides it at once and moves it once the message goes", async () => {
    trashGalleryItem(useGalleryStore.getState().items[1]);
    expect(listed()).toEqual(["/c.png", "/a.png"]);
    expect(calls.shown!.title).toBe("Moved “b.png” to the Trash");
    expect(calls.trash).not.toHaveBeenCalled();

    calls.media.mockResolvedValue([raw("/a.png", 1), raw("/c.png", 3)]);
    calls.shown!.onFinalize();
    await vi.waitFor(() => expect(useGalleryStore.getState().trashing.size).toBe(0));
    expect(calls.trash.mock.calls).toEqual([["/b.png"]]);
    expect(listed()).toEqual(["/c.png", "/a.png"]);
  });

  it("puts back all it covers on Undo, without touching a file", () => {
    const { items } = useGalleryStore.getState();
    trashGalleryItem(items[0]);
    trashGalleryItem(items[1]);
    expect(calls.shown!.title).toBe("Moved 2 files to the Trash");
    calls.shown!.onUndo();
    expect(listed()).toEqual(["/c.png", "/b.png", "/a.png"]);
    expect(calls.trash).not.toHaveBeenCalled();
  });

  it("takes several behind one Undo", () => {
    const { items } = useGalleryStore.getState();
    trashGalleryItems([items[0], items[2]]);
    expect(listed()).toEqual(["/b.png"]);
    expect(calls.shown!.title).toBe("Moved 2 files to the Trash");
    calls.shown!.onUndo();
    expect(listed()).toEqual(["/c.png", "/b.png", "/a.png"]);
  });

  it("shows a file again when it couldn't be moved, and says so", async () => {
    calls.trash.mockRejectedValue("No permission");
    trashGalleryItem(useGalleryStore.getState().items[0]);
    calls.shown!.onFinalize();
    await vi.waitFor(() => expect(listed()).toContain("/c.png"));
    expect(calls.error).toHaveBeenCalledWith("Couldn't move it to the Trash", { description: "No permission" });
  });

  it("keeps it hidden when the list is read meanwhile", async () => {
    trashGalleryItem(useGalleryStore.getState().items[0]);
    calls.media.mockResolvedValue([raw("/a.png", 1), raw("/b.png", 2), raw("/c.png", 3), raw("/d.png", 4)]);
    await useGalleryStore.getState().load();
    expect(listed()).toEqual(["/d.png", "/b.png", "/a.png"]);
    calls.shown!.onUndo();
  });
});
