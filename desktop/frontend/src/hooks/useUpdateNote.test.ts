// @vitest-environment happy-dom
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastOptions } from "../notifications/types";

const mocks = vi.hoisted(() => ({
  take: vi.fn(),
  version: vi.fn(() => Promise.resolve("2.16.1")),
  open: vi.fn(),
  notes: vi.fn(() => Promise.resolve({ releases: [], complete: true })),
  dismiss: vi.fn(),
  success: vi.fn<(title: string, options: ToastOptions) => void>(),
}));

vi.mock("../../bridge/commands", () => ({
  TakeUpdateNote: mocks.take,
  GetVersion: mocks.version,
  ReleaseNotes: mocks.notes,
}));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: mocks.open }));
vi.mock("../notifications/toast", () => ({
  toast: { success: mocks.success, dismiss: mocks.dismiss, remeasure: vi.fn() },
}));

import { useReleaseNotes } from "../store/releaseNotes";
import { tellUpdateNote } from "./useUpdateNote";

const note = { from: "2.14.0", to: "2.16.1" };
const quiet = { kept: 2, stopped: 0, ended: 0, actions: 0 };
const cutOff = { kept: 2, stopped: 1, ended: 0, actions: 1 };
const last = () => mocks.success.mock.calls.at(-1)!;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  useReleaseNotes.setState({}, true);
  mocks.notes.mockClear();
  mocks.dismiss.mockClear();
  mocks.take.mockReset().mockResolvedValue(null);
  mocks.success.mockClear();
  mocks.open.mockClear();
});

describe("tellUpdateNote", () => {
  it("says nothing on a launch that isn't an update, a first one included", async () => {
    await tellUpdateNote();
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("lets a watched update that stopped nothing close by itself", async () => {
    mocks.take.mockResolvedValue({ ...note, restart: quiet, unattended: false });
    await tellUpdateNote();
    expect(last()[0]).toBe("lpm updated to 2.16.1");
    expect(last()[1]).toMatchObject({ description: "2 agents kept running", duration: undefined });
  });

  it.each([
    ["something stopped", { ...note, restart: cutOff, unattended: false }],
    ["nobody was here", { ...note, restart: quiet, unattended: true }],
  ])("stays up when %s", async (_why, given) => {
    mocks.take.mockResolvedValue(given);
    await tellUpdateNote();
    expect(last()[1].duration).toBe(Infinity);
  });

  it("fetches what came since the version last read about, and opens the page of the one lpm is now", async () => {
    mocks.take.mockResolvedValue({ ...note, unattended: true });
    await tellUpdateNote();
    expect(mocks.notes).toHaveBeenCalledWith("2.14.0", "2.16.1");
    expect(last()[1].fold?.label).toBe("What's new");

    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    await act(async () => root.render(last()[1].fold!.content as ReactElement));
    act(() => host.querySelector("button")!.click());
    expect(mocks.open).toHaveBeenCalledWith("https://github.com/gug007/lpm/releases/tag/v2.16.1");
    expect(mocks.dismiss).toHaveBeenCalledWith("lpm-updated");
    act(() => root.unmount());
    host.remove();
  });

  it("comes back at the next launch until it's closed, then never again", async () => {
    mocks.take.mockResolvedValueOnce({ ...note, restart: cutOff, unattended: true });
    await tellUpdateNote();
    await tellUpdateNote();
    expect(mocks.success).toHaveBeenCalledTimes(2);
    expect(last()[1]).toMatchObject({
      description: "2 agents kept running · 1 agent stopped mid-task · 1 action stopped",
      duration: Infinity,
    });
    last()[1].onClose?.();
    await tellUpdateNote();
    expect(mocks.success).toHaveBeenCalledTimes(2);
  });

  it("leaves an unread note of another lpm alone", async () => {
    mocks.take.mockResolvedValueOnce({ ...note, unattended: true });
    await tellUpdateNote();
    mocks.version.mockResolvedValueOnce("2.20.0");
    await tellUpdateNote();
    expect(mocks.success).toHaveBeenCalledTimes(1);
  });
});
