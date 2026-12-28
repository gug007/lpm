// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  inUse: vi.fn(() => false),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, handler: (payload: unknown) => void) => {
    mocks.handlers.set(name, handler);
    return () => mocks.handlers.delete(name);
  },
}));
vi.mock("../agentToasts", () => ({ tabInUse: mocks.inUse }));
vi.mock("../conversation/agentTabView", () => ({ setAgentTabView: vi.fn() }));
vi.mock("../toastProject", () => ({ toastProject: (project: string) => project }));
vi.mock("../notifications/toast", () => ({ toast: { success: mocks.success, error: mocks.error } }));

import { setAgentTabView } from "../conversation/agentTabView";
import { useAnswerVideoStore } from "../store/answerVideo";
import { useAppStore } from "../store/app";
import { useSettingsStore } from "../store/settings";
import { useAnswerVideoToasts } from "./useAnswerVideoToasts";

const NEWS = { id: "v1", project: "shop", terminalId: "t1", ready: true, body: "How a coupon gets applied · 1:08" };

let root: Root;

function Harness() {
  useAnswerVideoToasts();
  return null;
}

const emit = (name: string, payload: unknown) => act(() => mocks.handlers.get(name)?.(payload));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useAnswerVideoStore.setState({ open: null, find: null });
  useSettingsStore.setState({ agentTabView: "conversation" });
  root = createRoot(document.createElement("div"));
  act(() => root.render(createElement(Harness)));
});

afterEach(() => act(() => root.unmount()));

describe("useAnswerVideoToasts", () => {
  it("plays the video in its chat from the toast", () => {
    const focus = vi.spyOn(useAppStore.getState(), "focusProjectTerminal").mockImplementation(() => {});
    emit("answer-video-done", NEWS);
    const [title, options] = mocks.success.mock.calls[0];
    expect(title).toBe("Your video is ready");
    expect(options).toMatchObject({ description: NEWS.body, action: { label: "Watch" } });
    options.action.onClick();
    expect(focus).toHaveBeenCalledWith("shop", "t1");
    expect(useAnswerVideoStore.getState()).toEqual({ open: "v1", find: "v1" });
  });

  it("stays quiet while the chat is on screen", () => {
    mocks.inUse.mockReturnValueOnce(true);
    emit("answer-video-done", NEWS);
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("speaks up while the tab on screen shows its terminal, and leads to the chat", () => {
    vi.spyOn(useAppStore.getState(), "focusProjectTerminal").mockImplementation(() => {});
    mocks.inUse.mockReturnValue(true);
    useSettingsStore.setState({ agentTabView: undefined });
    emit("answer-video-done", NEWS);
    emit("answer-video-done", { ...NEWS, id: "v2", ready: false });
    mocks.inUse.mockReturnValue(false);
    expect(mocks.success).toHaveBeenCalledTimes(1);
    mocks.error.mock.calls[0][1].action.onClick();
    expect(setAgentTabView).toHaveBeenCalledWith("conversation");
    expect(useAnswerVideoStore.getState().find).toBe("v2");
  });

  it("names a connected computer's project and tab as they are here", () => {
    emit("peer-answer-video-done", { ...NEWS, slug: "a1b2c3d4", ready: false, body: "It stopped while drawing the scenes" });
    expect(mocks.inUse).toHaveBeenCalledWith("peer-a1b2c3d4-shop", "peer-a1b2c3d4-t1");
    expect(mocks.error.mock.calls[0]).toMatchObject([
      "The video didn't finish",
      { description: "It stopped while drawing the scenes", project: "peer-a1b2c3d4-shop" },
    ]);
  });

  it("leads to the Gallery once the tab is closed", () => {
    emit("answer-video-done", { ...NEWS, terminalId: null });
    expect(mocks.success.mock.calls[0][1].action.label).toBe("Open Gallery");
  });
});
