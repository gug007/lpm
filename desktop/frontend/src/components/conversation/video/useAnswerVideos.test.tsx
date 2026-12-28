// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AnswerVideo } from "../../../conversation/answerVideo";
import { NOT_THERE, type LoadedBack } from "../../../conversation/loadBack";
import type { ConversationItem } from "../../../conversation/types";
import type { ConversationFeed } from "../../../conversation/useConversationFeed";
import { useAnswerVideoStore } from "../../../store/answerVideo";
import { useAnswerVideos } from "./useAnswerVideos";

const openGalleryView = vi.hoisted(() => vi.fn());
vi.mock("../../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../store/gallery", () => ({ openGalleryView }));
const error = vi.hoisted(() => vi.fn());
vi.mock("../../../notifications/toast", () => ({ toast: { error } }));

const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const ready: AnswerVideo = {
  id: "v",
  item: "old",
  depth: "idea",
  stage: "ready",
  step: 3,
  startedAt: 1,
  media: { path: "v.mp4", kind: "video", made: true },
};

let root: Root;
const showItem = vi.fn();
const loadBack = vi.fn<(id: string) => Promise<LoadedBack>>();
const SESSION = { provider: "claude" as const, sessionId: "s" };
const resolve = (path: string) => `/app/${path}`;

function Chat({ feed }: { feed: Partial<ConversationFeed> }) {
  useAnswerVideos(feed as ConversationFeed, "app", SESSION, true, showItem, resolve);
  return null;
}
const draw = (items: ConversationItem[], videos: AnswerVideo[] = [ready], loadingEarlier = false) =>
  act(async () => root.render(<Chat feed={{ list: { items, videos, more: true, loaded: true }, loadingEarlier, loadBack }} />));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  loadBack.mockResolvedValue("there");
  useAnswerVideoStore.setState({ open: "v", find: "v" });
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("goes to a video whose answer is loaded", async () => {
  await draw([text("old"), text("new")]);
  expect(showItem).toHaveBeenCalledWith("old");
  expect(loadBack).not.toHaveBeenCalled();
  expect(useAnswerVideoStore.getState()).toEqual({ open: "v", find: null });
});

it("loads back to an answer that's further up, then goes to it", async () => {
  await draw([text("new")], [ready], true);
  expect(loadBack).not.toHaveBeenCalled();
  await draw([text("new")]);
  expect(loadBack).toHaveBeenCalledWith("old");
  expect(showItem).not.toHaveBeenCalled();
  expect(useAnswerVideoStore.getState().find).toBe("v");
  await draw([text("old"), text("new")]);
  expect(showItem).toHaveBeenCalledWith("old");
  expect(useAnswerVideoStore.getState()).toEqual({ open: "v", find: null });
  expect(openGalleryView).not.toHaveBeenCalled();
});

it("plays it in the Gallery when the chat doesn't hold its answer any more", async () => {
  loadBack.mockResolvedValue("gone");
  await draw([text("new")]);
  expect(openGalleryView).toHaveBeenCalledWith("/app/v.mp4");
  expect(useAnswerVideoStore.getState()).toEqual({ open: null, find: null });
});

it("says so when a video that didn't finish was for an answer that's gone", async () => {
  loadBack.mockResolvedValue("gone");
  useAnswerVideoStore.setState({ open: null, find: "v" });
  await draw([text("new")], [{ ...ready, stage: "failed", media: undefined }]);
  expect(error).toHaveBeenCalledWith(NOT_THERE);
  expect(openGalleryView).not.toHaveBeenCalled();
});

it("stays in the chat when what's further up couldn't be read", async () => {
  loadBack.mockResolvedValue("failed");
  await draw([text("new")]);
  await draw([text("new")]);
  expect(loadBack).toHaveBeenCalledTimes(1);
  expect(openGalleryView).not.toHaveBeenCalled();
  expect(useAnswerVideoStore.getState()).toEqual({ open: "v", find: null });
});

it("goes to the video that's back in place of one that didn't finish", async () => {
  useAnswerVideoStore.setState({ open: null, find: "v2" });
  await draw([text("old")], [{ ...ready, unfinished: { id: "v2", why: "It stopped" } }]);
  expect(showItem).toHaveBeenCalledWith("old");
});
