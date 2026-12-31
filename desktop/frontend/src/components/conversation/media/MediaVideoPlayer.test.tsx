// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "main", onFocusChanged: async () => () => {}, listen: async () => () => {} }),
}));
vi.mock("../../mediaPreview", async (original) => ({
  ...(await original<typeof import("../../mediaPreview")>()),
  useMediaPreview: (path: string) => ({ src: `lpm-media://${path}`, error: null, onLoadedMetadata: () => {}, onError: () => {} }),
}));
vi.mock("../../gallery/useGallerySrc", () => ({ useGallerySrc: () => (path: string | null) => path && `lpm-media://${path}` }));

const VTT = "WEBVTT\n\n00:00.000 --> 00:09.000\nA coupon is checked twice.\n\n00:20.000 --> 00:30.000\nAgain when the order is placed.\n";
const fetched = vi.fn(async () => new Response(VTT));
vi.stubGlobal("fetch", fetched);

const { useVideoPlayerStore } = await import("../../../store/videoPlayer");
const { MediaVideoPlayer } = await import("./MediaVideoPlayer");
const { MediaViewerVideo } = await import("./MediaViewerVideo");

const video = { path: "/v/coupon.mp4", kind: "video" as const, made: true, duration: 64 };
const captioned = { ...video, captions: "/v/coupon.vtt" };

let root: Root;
let container: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  useVideoPlayerStore.setState({ speed: 1, captions: undefined });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  fetched.mockClear();
});

const show = (media: typeof video) =>
  act(async () => root.render(<MediaVideoPlayer key={media.path} media={media} poster={null} onOpen={() => {}} />));
const label = (name: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
const player = () => container.querySelector("video")!;
const SAID = "A coupon is checked twice.";

describe("a video playing in the chat", () => {
  it("offers its speeds, and holds the one picked for the next video", async () => {
    await show(video);
    act(() => label("Speed, 1×")!.click());
    const speeds = [...document.querySelectorAll('[role="menuitemradio"]')];
    expect(speeds.map((s) => s.textContent)).toEqual(["1×", "1.25×", "1.5×", "1.75×", "2×"]);
    act(() => (speeds[3] as HTMLButtonElement).click());
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(player().playbackRate).toBe(1.75);
    await show({ ...video, path: "/v/other.mp4" });
    act(() => void player().dispatchEvent(new Event("loadedmetadata")));
    expect(player().playbackRate).toBe(1.75);
  });

  it("offers captions only when it has them", async () => {
    await show(video);
    expect(label("Captions")).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
    await show({ ...captioned, path: "/v/b.mp4" });
    expect(container.textContent).not.toContain(SAID);
    act(() => label("Captions")!.click());
    expect(container.textContent).toContain(SAID);
    expect(useVideoPlayerStore.getState().captions).toBe(true);
  });

  it("shows captions while its sound is off, for this video only", async () => {
    await show(captioned);
    act(() => label("Turn sound off")!.click());
    expect(player().muted).toBe(true);
    expect(container.textContent).toContain(SAID);
    expect(useVideoPlayerStore.getState().captions).toBeUndefined();
    act(() => label("Turn sound on")!.click());
    expect(player().muted).toBe(false);
    expect(container.textContent).not.toContain(SAID);
  });

  it("keeps what's picked on the full window's own controls", async () => {
    useVideoPlayerStore.setState({ speed: 1.5, captions: true });
    await act(async () => root.render(<MediaViewerVideo media={captioned} onTime={() => {}} />));
    const el = player();
    expect(el.querySelector("track")!.hasAttribute("default")).toBe(true);
    Object.defineProperty(el, "readyState", { value: 1 });
    act(() => void el.dispatchEvent(new Event("loadedmetadata")));
    expect(el.playbackRate).toBe(1.5);
    el.playbackRate = 2;
    act(() => void el.dispatchEvent(new Event("ratechange")));
    expect(useVideoPlayerStore.getState().speed).toBe(2);
    el.playbackRate = 0.5;
    act(() => void el.dispatchEvent(new Event("ratechange")));
    expect(useVideoPlayerStore.getState().speed).toBe(2);
  });
});
