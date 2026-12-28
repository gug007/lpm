// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import type { AgentVideo } from "../../../conversation/agentVideos";
import { parseMakingVideos } from "../../../makingVideos";
import { useMakingVideosStore } from "../../../store/makingVideos";
import { ConversationPromptBubble } from "../ConversationPromptBubble";
import {
  ConversationScopeContext,
  ConversationStateContext,
  type ConversationScope,
  type ConversationState,
} from "../conversationScope";
import { MediaVideo } from "../media/MediaVideo";
import { AgentVideos } from "./AgentVideos";

vi.mock("../../../../bridge/runtime", () => ({ BrowserOpenURL: () => {}, EventsOn: () => () => {} }));
vi.mock("../../useMediaHttpBase", () => ({ useMediaHttpBase: () => ({ base: null, ready: true }) }));

let container: HTMLDivElement;
let root: Root;
const send = vi.fn(() => true);
const scope = {
  send,
  scroller: { current: null },
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  resolve: (path: string) => path,
} as unknown as ConversationScope;

const making: AgentVideo = {
  id: "/v/tour",
  title: "Turn an answer into a video",
  stage: "making",
  step: 0,
  startedAt: Date.now(),
  runAt: Date.now(),
};
const still = "/v/tour/frames/04.jpg";
const media = { path: "/v/tour/tour.mp4", kind: "video" as const, made: true, duration: 153 };

function draw(node: React.ReactNode, videos: AgentVideo[] = []) {
  const store = createStore<ConversationState>(() => ({
    live: false,
    revealed: false,
    stopped: new Map(),
    agentVideos: new Map(videos.map((v) => [v.id, v])),
  }));
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationStateContext.Provider value={store}>{node}</ConversationStateContext.Provider>
      </ConversationScopeContext.Provider>,
    ),
  );
}
const show = (...videos: AgentVideo[]) =>
  draw(<AgentVideos ids={videos.map((v) => v.id)} since={Date.now() - 3 * 60_000} />, videos);
const text = () => container.textContent;
const button = (name: string) =>
  [...container.querySelectorAll<HTMLElement>("button")].find(
    (el) => el.getAttribute("aria-label") === name || el.textContent?.trim() === name,
  );
const click = (el: HTMLElement | undefined) => act(() => el?.click());

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  HTMLMediaElement.prototype.canPlayType = () => "maybe";
  send.mockClear();
  useMakingVideosStore.setState({ videos: [], opened: new Set() });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("is the player it will be from the start, before there's a picture too", () => {
  show(making);
  expect(text()).toContain("Turn an answer into a video");
  expect(text()).toContain("Writing the script");
  expect(text()).toContain("3 min so far");
  expect(container.querySelector("figure")).not.toBeNull();
  expect(container.querySelector("figure img")).toBeNull();

  const now = { label: "Rendering the video", percent: 62, endsAt: Date.now() + 5 * 60_000 };
  show({ ...making, step: 3, still, now });
  expect(container.querySelector("figure img")?.getAttribute("src")).toContain("04.jpg");
  expect(text()).toContain("62%");
  expect(text()).toContain("Rendering the video");
  expect(text()).toContain("5 min left");
  expect(button("Play Turn an answer into a video")).toBeUndefined();
});

it("asks the agent to stop it once, and again after another run", () => {
  show(making);
  click(button("Stop"));
  expect(send).toHaveBeenCalledWith("Stop making the video.");
  expect(button("Stop")).toBeUndefined();
  expect(button("Stopping…")?.hasAttribute("disabled")).toBe(true);
  show({ ...making, runAt: making.runAt + 60_000 });
  expect(button("Stop")).toBeDefined();
});

it("tells two of one prompt apart, to the reader and the agent", () => {
  show({ ...making, id: "/v/low", quality: "low" }, { ...making, id: "/v/high", quality: "high" });
  expect(container.querySelectorAll("figure")).toHaveLength(2);
  expect(text()).toContain("Low quality · Turn an answer into a video");
  click(button("Stop"));
  expect(send).toHaveBeenCalledWith("Stop making the video “Turn an answer into a video” (low quality).");
});

const finished: AgentVideo = { ...making, step: 3, stage: "ready", still, media };

it("plays where it was made, and never by itself", () => {
  const listed = { id: finished.id, project: "app", stage: "ready", path: media.path };
  useMakingVideosStore.setState({ videos: parseMakingVideos([listed]) });
  show(finished);
  expect(text()).toContain("2:33");
  expect(container.querySelector("video")).toBeNull();
  click(button("Play Turn an answer into a video"));
  act(() => void container.querySelector("video")!.dispatchEvent(new Event("play", { bubbles: true })));
  expect(useMakingVideosStore.getState().opened.has("/v/tour")).toBe(true);
  draw(null);
  show(finished);
  expect(container.querySelector("video")).toBeNull();
});

it("waits to be played again once it's made again", () => {
  show(finished);
  click(button("Play Turn an answer into a video"));
  const again = { runAt: making.runAt + 60_000 };
  show({ ...making, ...again });
  show({ ...finished, ...again });
  expect(container.querySelector("video")).toBeNull();
  expect(button("Play Turn an answer into a video")).toBeDefined();
});

it("goes on in the reply that takes its place, from where it was", () => {
  const reply = <MediaVideo media={media} src={(path) => path} onOpen={() => {}} />;
  const at = (seconds: number, paused: boolean) => {
    const el = container.querySelector("video")!;
    Object.defineProperty(el, "paused", { configurable: true, value: paused });
    el.currentTime = seconds;
    act(() => void el.dispatchEvent(new Event("timeupdate", { bubbles: true })));
  };
  show(finished);
  click(button("Play Turn an answer into a video"));
  at(12, false);
  draw(reply);
  const video = container.querySelector("video");
  act(() => void video?.dispatchEvent(new Event("loadedmetadata", { bubbles: true })));
  expect(video?.currentTime).toBe(12);

  draw(null);
  show(finished);
  click(button("Play Turn an answer into a video"));
  at(12, true);
  draw(reply);
  expect(container.querySelector("video")).toBeNull();
});

it("says why one came to nothing, and asks for another go", () => {
  show({ ...making, step: 3, stage: "failed", still, error: "Nothing answered at localhost:3000" });
  expect(text()).toContain("The video didn’t finish");
  expect(text()).toContain("Nothing answered at localhost:3000");
  click(button("Try again"));
  expect(send).toHaveBeenCalledWith("The video didn’t finish. Try making it again.");
});

it("shows a request for a video as one, not by its command", () => {
  draw(<ConversationPromptBubble id="p" text="/explaincast Turn an answer into a video --quality high" />);
  expect(text()).toBe("Video · High qualityTurn an answer into a video");
  draw(<ConversationPromptBubble id="p" text="$explaincast Tour" />);
  expect(text()).toBe("VideoTour");
  draw(<ConversationPromptBubble id="p" text="/review the change" />);
  expect(text()).toBe("/review the change");
});
