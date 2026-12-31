// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GalleryItem } from "../../gallery/galleryModel";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../../bridge/runtime", async (original) => ({
  ...(await original<typeof import("../../../bridge/runtime")>()),
  EventsOn: () => () => {},
}));
vi.mock("../../hooks/useIsFullscreen", () => ({ useIsFullscreen: () => false }));
vi.mock("../mediaPreview", async (original) => ({
  ...(await original<typeof import("../mediaPreview")>()),
  useMediaPreview: (path: string) => ({ src: path, error: null, size: null, meta: null, onLoadedMetadata: () => {}, onError: () => {} }),
}));
const copy = vi.hoisted(() => vi.fn(async (_src: string) => {}));
vi.mock("../conversation/media/copyImage", () => ({ copyImage: copy }));
const clipboard = vi.hoisted(() => vi.fn(async (_text: string, _done?: string) => {}));
vi.mock("../files/fileActions", async (original) => ({
  ...(await original<typeof import("../files/fileActions")>()),
  copyText: clipboard,
}));
const said = vi.hoisted(() => vi.fn());
vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { success: said, error: vi.fn() }) }));

const { isMac } = await import("../../platform");
const { GalleryViewer } = await import("./GalleryViewer");

const file = (name: string, kind: "image" | "video" = "image") => ({
  kind, path: `/p/${name}`, at: 1, title: "", prompt: "A diagram", project: "web", agent: "claude", model: "", cents: 0,
  bytes: 1, width: 1600, height: 900, duration: null, poster: null, captions: null, chapters: [],
});
const items: GalleryItem[] = [
  file("a.png"),
  file("b.png"),
  file("c.mp4", "video"),
  { ...file("d.mp4", "video"), captions: "/p/d.vtt", chapters: [{ at: 0, title: "The code" }, { at: 24, title: "Checked again" }] },
  { ...file("e.mp4", "video"), chapters: [{ at: 0, title: "Only this" }] },
];
const VTT = "WEBVTT\n\n00:00.000 --> 00:04.000\nYou type a code at checkout,\n\n00:04.000 --> 00:06.000\nhere SPRING20.\n\n00:24.000 --> 00:30.000\nThe server checks it again.\n";
vi.stubGlobal("fetch", vi.fn(async () => new Response(VTT)));

let root: Root;
let container: HTMLElement;
const show = (path: string) =>
  act(() =>
    root.render(
      <GalleryViewer items={items} path={path} where="web" src={(p) => p} projectName={(p) => p} fallbackProject={null} onPick={() => {}} onClose={() => {}} />,
    ),
  );
beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  show("/p/a.png");
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

const picture = () => document.querySelector<HTMLImageElement>('img[alt="A diagram"]')!;
const button = (label: string) => document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
const percent = () => button("Reset zoom")?.textContent;
const frame = () => {
  for (const [key, value] of Object.entries({ offsetWidth: 800, offsetHeight: 450, offsetLeft: 0, offsetTop: 0 }))
    Object.defineProperty(picture(), key, { configurable: true, value });
};
const wheel = (init: WheelEventInit) => {
  const e = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...init });
  if (init.metaKey) Object.defineProperty(e, "metaKey", { value: true });
  act(() => void picture().dispatchEvent(e));
};
const press = () => {
  const e = new KeyboardEvent("keydown", { key: "c", metaKey: isMac, ctrlKey: !isMac, bubbles: true, cancelable: true });
  act(() => void document.body.dispatchEvent(e));
  return e.defaultPrevented;
};

describe("a picture open in the Gallery", () => {
  it("opens fitted, zooms with the control and goes back to it", () => {
    expect(percent()).toBe("100%");
    expect(button("Zoom out")!.disabled).toBe(true);
    act(() => button("Zoom in")!.click());
    expect(percent()).toBe("125%");
    expect(picture().style.transform).toContain("scale(1.25)");
    act(() => button("Reset zoom")!.click());
    expect(percent()).toBe("100%");
    expect(picture().style.transform).toBe("");
  });

  it("zooms at the pointer with a scroll, moves, and the next file starts fitted", () => {
    frame();
    wheel({ deltaY: -10 });
    expect(percent()).toBe("100%");
    act(() => void picture().dispatchEvent(new MouseEvent("dblclick", { bubbles: true, clientX: 800, clientY: 225 })));
    expect(percent()).toBe("250%");
    expect(picture().style.transform).toBe("translate(-75%, 0%) scale(2.5)");
    wheel({ deltaX: -80, deltaY: 0 });
    expect(picture().style.transform).toBe("translate(-65%, 0%) scale(2.5)");
    show("/p/b.png");
    expect(percent()).toBe("100%");
    show("/p/c.mp4");
    expect(percent()).toBeUndefined();
  });

  it("copies the picture from its details, and with the keyboard", async () => {
    const action = [...document.querySelectorAll("aside button")].find((b) => b.textContent?.startsWith("Copy image"))!;
    expect(action.parentElement!.firstElementChild).toBe(action);
    await act(async () => (action as HTMLButtonElement).click());
    expect(copy).toHaveBeenCalledWith("/p/a.png");
    expect(said).toHaveBeenCalledWith("Image copied");
    expect(press()).toBe(true);
    expect(copy).toHaveBeenCalledTimes(2);
  });

  it("leaves the keys to selected text, and to a video", () => {
    const selection = vi.spyOn(window, "getSelection").mockReturnValue({ isCollapsed: false } as Selection);
    expect(press()).toBe(false);
    selection.mockRestore();
    show("/p/c.mp4");
    expect(press()).toBe(false);
    expect(document.querySelector("aside")!.textContent).not.toContain("Copy image");
    expect(copy).not.toHaveBeenCalled();
  });
});

describe("what an open video says", () => {
  const aside = () => document.querySelector("aside")!;
  const named = (text: string) => [...aside().querySelectorAll("button")].find((b) => b.textContent === text)!;
  const rows = () => [...aside().querySelectorAll<HTMLButtonElement>("button[aria-current]")];
  const reading = () => rows().filter((r) => r.getAttribute("aria-current") === "true").map((r) => r.textContent);

  it("stands beside its chapters, follows it, and plays from a sentence", async () => {
    await act(async () => show("/p/d.mp4"));
    expect(rows().map((r) => r.textContent)).toEqual(["0:00The code", "0:24Checked again"]);
    act(() => named("Transcript").click());
    expect(rows().map((r) => r.textContent)).toEqual([
      "0:00You type a code at checkout, here SPRING20.",
      "0:24The server checks it again.",
    ]);
    const video = document.querySelector("video")!;
    const play = vi.spyOn(video, "play").mockResolvedValue();
    act(() => rows()[1].click());
    expect(video.currentTime).toBe(24);
    expect(play).toHaveBeenCalled();
    act(() => void video.dispatchEvent(new Event("timeupdate")));
    expect(reading()).toEqual(["0:24The server checks it again."]);
    act(() => named("Copy").click());
    expect(clipboard).toHaveBeenCalledWith("You type a code at checkout, here SPRING20. The server checks it again.", "Transcript copied");
  });

  it("is only its chapters when it has no captions", async () => {
    await act(async () => show("/p/e.mp4"));
    expect(aside().textContent).toContain("Chapters");
    expect(aside().textContent).not.toContain("Transcript");
    expect(rows()).toHaveLength(1);
  });
});
