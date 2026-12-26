// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const open = vi.hoisted(() => vi.fn());
vi.mock("../openMakingVideo", () => ({ openMakingVideo: open }));
vi.mock("../../bridge/commands", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn(async () => [])) }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));

import type { MakingVideo } from "../makingVideos";
import { useGalleryStore } from "../store/gallery";
import { useMakingVideosStore } from "../store/makingVideos";
import { SidebarVideoRows } from "./SidebarVideoRows";

let container: HTMLDivElement;
let root: Root;

const video = (id: string, extra: Partial<MakingVideo> = {}): MakingVideo => ({
  id,
  project: "web",
  title: `Video ${id}`,
  stage: "making",
  step: 3,
  startedAt: Date.now(),
  now: { label: "Rendering the video", percent: 62, endsAt: Date.now() + 240_000 },
  answer: false,
  ...extra,
});
const show = (videos: MakingVideo[]) => {
  useMakingVideosStore.setState({ videos });
  act(() => root.render(<SidebarVideoRows projectName="web" indented={false} />));
};
const lines = () => [...container.querySelectorAll("button")].map((el) => el.textContent);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  open.mockReset();
  useGalleryStore.setState({ seenAt: 0 });
  useMakingVideosStore.setState({ videos: [], opened: new Set() });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a project's videos in the sidebar", () => {
  it("say how long each has left, of its own project only", () => {
    show([video("a"), video("b", { project: "api" }), video("c", { step: 0, now: undefined })]);
    expect(lines()).toEqual(["Video a4 min left", "Video cscript"]);
  });

  it("take no room without one", () => {
    show([]);
    expect(container.innerHTML).toBe("");
  });

  it("fold past three, and stay after they end until opened", () => {
    show([
      video("a"),
      video("b"),
      video("c"),
      video("d"),
      video("e", { stage: "ready", now: undefined, duration: 48, endedAt: Date.now() }),
      video("f", { stage: "failed", now: undefined, error: "No page there" }),
    ]);
    expect(lines()).toEqual(["Video e0:48", "Video fdidn’t finish", "Video a4 min left", "3 more being made"]);
    act(() => container.querySelectorAll("button")[1].click());
    expect(open.mock.calls[0][0].id).toBe("f");
    act(() => useMakingVideosStore.getState().open(["e", "f"]));
    expect(lines()).toEqual(["Video a4 min left", "Video b4 min left", "Video c4 min left", "1 more being made"]);
  });
});
