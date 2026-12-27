import { beforeEach, describe, expect, it, vi } from "vitest";
import { VIDEO_SETUP_PARTS, type VideoSetupPart } from "../videoSetup";

const bridge = vi.hoisted(() => ({
  check: vi.fn<() => Promise<VideoSetupPart[]>>(),
  install: vi.fn<(part: string) => Promise<void>>(),
  peer: vi.fn<(slug: string, cmd: string, args: unknown) => Promise<unknown>>(),
  state: vi.fn<() => Promise<unknown>>(),
}));
vi.mock("../../bridge/commands", () => ({
  VideoSetupCheck: () => bridge.check(),
  VideoSetupInstall: (part: string) => bridge.install(part),
  PeerInvoke: (slug: string, cmd: string, args: unknown) => bridge.peer(slug, cmd, args),
  PeerState: () => bridge.state(),
}));
vi.mock("../notifications/toast", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));

import { closeVideoSetup, ensureVideoReady, HERE, installVideoSetup, openVideoSetup, useVideoSetup, videoSetupOf } from "./videoSetup";
import { toast } from "../notifications/toast";
import { useAnswerMode } from "./answerMode";

const all = (ready: boolean): VideoSetupPart[] =>
  VIDEO_SETUP_PARTS.map((id) => ({
    id,
    ready: ready || id === "node" || id === "ffmpeg",
    needsHomebrew: false,
  }));

const then = {
  run: () => useAnswerMode.getState().setMode("t1", "video"),
  says: "Next.",
};

const server = (supportsVideoSetup: boolean) => ({ slug: "server", alias: "Studio", connected: true, supportsVideoSetup });

beforeEach(() => {
  bridge.check.mockReset();
  bridge.install.mockReset();
  bridge.peer.mockReset();
  bridge.state.mockReset().mockResolvedValue({ peers: [server(true)] });
  vi.mocked(toast.error).mockClear();
  useVideoSetup.setState({ computers: {}, open: null });
  useAnswerMode.setState({ modes: {} });
});

describe("ensureVideoReady", () => {
  it("lets the click through when everything is there, and stops checking", async () => {
    bridge.check.mockResolvedValue(all(true));
    expect(await ensureVideoReady(then)).toBe(true);
    expect(await ensureVideoReady(then)).toBe(true);
    expect(bridge.check).toHaveBeenCalledTimes(1);
    expect(useVideoSetup.getState().open).toBeNull();
  });

  it("opens the window for the terminal that asked when something's missing", async () => {
    bridge.check.mockResolvedValue(all(false));
    expect(await ensureVideoReady(then)).toBe(false);
    expect(useVideoSetup.getState().open).toBe(HERE);
    expect(videoSetupOf(HERE).then).toBe(then);
  });

  it("doesn't stand in the way when the computer can't be checked", async () => {
    bridge.check.mockRejectedValue("nope");
    expect(await ensureVideoReady(then)).toBe(true);
  });
});

describe("installVideoSetup", () => {
  it("installs the missing parts in order, then turns Video on where it was asked", async () => {
    bridge.check.mockResolvedValueOnce(all(false)).mockResolvedValueOnce(all(true));
    await ensureVideoReady(then);
    bridge.install.mockResolvedValue(undefined);
    await installVideoSetup();
    expect(bridge.install.mock.calls.map(([p]) => p)).toEqual(["skill", "chromium", "reader", "voice", "xcodeTools"]);
    expect(useAnswerMode.getState().modes).toEqual({ t1: "video" });
    expect(videoSetupOf(HERE)).toMatchObject({ running: false, then: null });
    expect(useVideoSetup.getState().open).toBeNull();
  });

  it("keeps going past a part that fails and leaves the window saying which", async () => {
    bridge.check.mockResolvedValueOnce(all(false)).mockResolvedValueOnce(all(false));
    await ensureVideoReady(then);
    bridge.install.mockImplementation(async (p) => {
      if (p === "chromium") throw "no network";
    });
    await installVideoSetup();
    expect(bridge.install).toHaveBeenCalledTimes(5);
    const s = videoSetupOf(HERE);
    expect(s.runs.chromium).toBe("failed");
    expect(s.errors.chromium).toBe("no network");
    expect(s.runs.voice).toBe("done");
    expect(useVideoSetup.getState().open).toBe(HERE);
    expect(useAnswerMode.getState().modes).toEqual({});
  });
});

describe("a paired computer's setup", () => {
  const onServer = (ready: boolean) => async (_slug: string, cmd: string) => (cmd === "video_setup_check" ? all(ready) : null);

  it("is checked and installed there, apart from this one's", async () => {
    bridge.peer.mockImplementation(onServer(false));
    expect(await ensureVideoReady(then, "server")).toBe(false);
    expect(useVideoSetup.getState().open).toBe("server");
    expect(videoSetupOf(HERE).parts).toBeNull();

    bridge.peer.mockClear();
    bridge.peer.mockImplementation(onServer(true));
    await installVideoSetup("server");
    expect(bridge.peer.mock.calls[0]).toEqual(["server", "video_setup_install", { part: "skill" }]);
    expect(bridge.install).not.toHaveBeenCalled();
    expect(useAnswerMode.getState().modes).toEqual({ t1: "video" });
  });

  it("waits for an update of an lpm too old to be set up from here", async () => {
    bridge.state.mockResolvedValue({ peers: [server(false)] });
    bridge.peer.mockImplementation(onServer(false));
    expect(await ensureVideoReady(then, "server")).toBe(false);
    expect(useVideoSetup.getState().open).toBeNull();
    expect(toast.error).toHaveBeenCalledWith("Update lpm on Studio to set up videos there");
  });

  it("makes a video on an older lpm that has everything", async () => {
    bridge.state.mockResolvedValue({ peers: [server(false)] });
    bridge.peer.mockImplementation(onServer(true));
    expect(await ensureVideoReady(then, "server")).toBe(true);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("leaves another computer's window open as it finishes", async () => {
    bridge.peer.mockImplementation(onServer(false));
    await ensureVideoReady(then, "server");
    closeVideoSetup();
    openVideoSetup();
    bridge.peer.mockImplementation(onServer(true));
    await installVideoSetup("server");
    expect(useVideoSetup.getState().open).toBe(HERE);
  });
});
