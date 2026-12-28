// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const list = vi.hoisted(() => vi.fn(async (_machine: string): Promise<unknown> => []));
const error = vi.hoisted(() => vi.fn());
const inUse = vi.hoisted(() => vi.fn(() => false));
const listeners = vi.hoisted(() => new Map<string, (from?: { machine: string }) => void>());
vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : prop === "VideosMaking" ? list : vi.fn(async () => [])),
  }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, heard: (from?: { machine: string }) => void) => {
    listeners.set(name, heard);
    return () => listeners.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error }) }));
vi.mock("../agentToasts", () => ({ tabInUse: inUse }));
vi.mock("../toastProject", () => ({ toastProject: () => undefined }));

import { useAnswerVideoStore } from "../store/answerVideo";
import { useGalleryStore } from "../store/gallery";
import { useMakingVideosStore } from "../store/makingVideos";
import { useSettingsStore } from "../store/settings";
import { useMakingVideosSync } from "./useMakingVideosSync";

let root: Root;
const Host = () => {
  useMakingVideosSync();
  return null;
};
const video = (id: string, stage: string, extra: object = {}) => ({ id, project: "web", title: "Export", stage, step: 3, startedAt: 1, ...extra });
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done))));
const says = async (videos: unknown[]) => {
  list.mockResolvedValue(videos);
  listeners.get("videos-making-changed")?.();
  await settle();
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  error.mockReset();
  inUse.mockReturnValue(false);
  list.mockReset().mockResolvedValue([]);
  useGalleryStore.setState({ peers: [] });
  useSettingsStore.setState({ agentTabView: "conversation" });
  useMakingVideosStore.setState({ byMachine: {}, videos: [], opened: new Set() });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Host />));
});
afterEach(() => act(() => root.unmount()));

describe("videos being made, kept current", () => {
  it("says when an agent's video came to nothing, once, with the way to its tab", async () => {
    await says([video("/m/a", "making", { terminalId: "t1" })]);
    expect(useMakingVideosStore.getState().videos).toHaveLength(1);
    await says([video("/m/a", "failed", { terminalId: "t1", error: "No page there" })]);
    await says([video("/m/a", "failed", { terminalId: "t1", error: "No page there" })]);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]).toMatchObject(["A video didn’t finish", { description: "Export · No page there", action: { label: "Open tab" } }]);
  });

  it("leaves an answer's video to its own toast", async () => {
    await says([video("v1", "making", { answer: true })]);
    await says([video("v1", "failed", { answer: true })]);
    expect(error).not.toHaveBeenCalled();
  });

  it("takes one that ends in the tab on screen, or is played in its chat, as opened", async () => {
    await says([video("v1", "making", { answer: true }), video("v2", "ready", { answer: true })]);
    inUse.mockReturnValue(true);
    await says([video("v1", "ready", { answer: true }), video("v2", "ready", { answer: true })]);
    expect([...useMakingVideosStore.getState().opened]).toEqual(["v1"]);
    act(() => useAnswerVideoStore.setState({ open: "v2" }));
    expect([...useMakingVideosStore.getState().opened]).toEqual(["v1", "v2"]);
    expect(JSON.parse(localStorage.getItem("lpm.videos.opened") ?? "[]")).toEqual(["v1", "v2"]);
  });

  it("leaves an answer's unopened while the tab on screen shows its terminal", async () => {
    useSettingsStore.setState({ agentTabView: "terminal" });
    inUse.mockReturnValue(true);
    await says([video("v1", "making", { answer: true }), video("/m/a", "making")]);
    await says([video("v1", "ready", { answer: true }), video("/m/a", "ready")]);
    expect([...useMakingVideosStore.getState().opened]).toEqual(["/m/a"]);
  });

  it("asks a connected computer for its own too", async () => {
    list.mockImplementation(async (machine) => (machine ? [video("/@peer-x/m/b", "making")] : [video("/m/a", "making")]));
    act(() => useGalleryStore.setState({ peers: [{ slug: "x" } as never] }));
    await settle();
    expect(useMakingVideosStore.getState().videos.map((v) => v.id)).toEqual(["/m/a", "/@peer-x/m/b"]);
  });

  it("asks only the computer whose videos moved on, and shows its own while another is slow", async () => {
    act(() => useGalleryStore.setState({ peers: [{ slug: "x" } as never] }));
    await settle();
    list.mockClear().mockImplementation((machine) => (machine ? new Promise(() => {}) : Promise.resolve([video("/m/a", "making")])));
    listeners.get("videos-making-changed")?.({ machine: "x" });
    expect(list.mock.calls).toEqual([["peer-x-"]]);
    listeners.get("videos-making-changed")?.();
    await settle();
    expect(list).toHaveBeenCalledTimes(2);
    expect(useMakingVideosStore.getState().videos.map((v) => v.id)).toEqual(["/m/a"]);
  });

  it("forgets a computer's once it's gone", async () => {
    list.mockImplementation(async (machine) => (machine ? [video("/@peer-x/m/b", "making")] : []));
    act(() => useGalleryStore.setState({ peers: [{ slug: "x" } as never] }));
    await settle();
    expect(useMakingVideosStore.getState().videos).toHaveLength(1);
    act(() => useGalleryStore.setState({ peers: [] }));
    expect(useMakingVideosStore.getState().videos).toEqual([]);
  });
});
