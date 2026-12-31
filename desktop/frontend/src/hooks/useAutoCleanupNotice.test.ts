// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  success: vi.fn(),
  warning: vi.fn(),
  setView: vi.fn(),
  showLast: vi.fn(),
  show: vi.fn(),
  showAutomatic: vi.fn(),
  loading: vi.fn(),
  error: vi.fn(),
  cleanUpFromNowOn: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, handler: (payload: unknown) => void) => {
    h.handlers.set(name, handler);
    return () => h.handlers.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({
  toast: { success: h.success, warning: h.warning, loading: h.loading, error: h.error },
}));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ setView: h.setView }) } }));
vi.mock("../store/disk", () => ({
  useDisk: { getState: () => ({ showLast: h.showLast, show: h.show, showAutomatic: h.showAutomatic }) },
}));
vi.mock("../cleanUpFromNowOn", () => ({ cleanUpFromNowOn: h.cleanUpFromNowOn }));

import { useAutoCleanupNotice } from "./useAutoCleanupNotice";

let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  root = createRoot(document.createElement("div"));
  act(() => root.render(createElement(() => (useAutoCleanupNotice(), null))));
});

afterEach(() => {
  act(() => root.unmount());
  expect(h.handlers.size).toBe(0);
});

it("says what was cleaned until it's read, and leads to the list", () => {
  h.handlers.get("disk-auto-done")!({ title: "Freed 12.4 GB", body: "136 GB is free now." });
  const [title, options] = h.success.mock.calls[0]!;
  expect(title).toBe("Freed 12.4 GB");
  expect(options).toMatchObject({ description: "136 GB is free now.", duration: Infinity, event: "diskCleanup" });
  options.action.onClick();
  expect(h.showLast).toHaveBeenCalledWith("");
  expect(h.setView).toHaveBeenCalledWith("disk");
});

it("leads to the connected computer it's about", () => {
  h.handlers.get("peer-disk-auto-done")!({ slug: "aaaaaaaa", title: "Freed 3 GB on Studio", body: "" });
  h.success.mock.calls[0]![1].action.onClick();
  expect(h.showLast).toHaveBeenCalledWith("aaaaaaaa");
});

it("says when a disk is getting full, and leads to its page", () => {
  h.handlers.get("disk-low")!({ title: "The disk is getting full", body: "31 GB is free." });
  h.handlers.get("peer-disk-low")!({ slug: "aaaaaaaa", title: "The disk is getting full on Studio", body: "" });
  const [here, there] = h.warning.mock.calls;
  expect(here![1]).toMatchObject({ description: "31 GB is free.", event: "diskLow" });
  here![1].action.onClick();
  expect(h.show).toHaveBeenLastCalledWith("");
  there![1].action.onClick();
  expect(h.show).toHaveBeenLastCalledWith("aaaaaaaa");
  expect(h.setView).toHaveBeenCalledTimes(2);
});

it("offers automatic cleanup only where it's off", () => {
  h.handlers.get("disk-low")!({ title: "The disk is getting full", body: "", automaticOff: true });
  h.handlers.get("disk-low")!({ title: "The disk is getting full", body: "", automaticOff: false });
  const [off, on] = h.warning.mock.calls;
  expect(off![1].actions).toMatchObject([{ label: "Clean up automatically", staysOpen: true }]);
  expect(on![1].actions).toBeUndefined();
});

it("turns the alert into what cleaning up at once freed", async () => {
  h.cleanUpFromNowOn.mockResolvedValue(true);
  h.handlers.get("peer-disk-low")!({ slug: "aaaaaaaa", title: "", body: "", automaticOff: true });
  await act(async () => h.warning.mock.calls[0]![1].actions[0].onClick());
  expect(h.cleanUpFromNowOn).toHaveBeenCalledWith("aaaaaaaa");
  expect(h.loading.mock.calls[0]![1].id).toBe("disk-low:aaaaaaaa");
  expect(h.success).not.toHaveBeenCalled();

  h.handlers.get("peer-disk-auto-done")!({ slug: "aaaaaaaa", title: "Freed 12 GB on Studio", body: "", asked: true });
  const [title, options] = h.success.mock.calls[0]!;
  expect(title).toBe("Freed 12 GB on Studio");
  expect(options).toMatchObject({ id: "disk-low:aaaaaaaa", action: { label: "See settings" } });
  options.action.onClick();
  expect(h.showAutomatic).toHaveBeenCalledWith("aaaaaaaa");
});

it("says so when the first cleanup only comes later, or it couldn't be turned on", async () => {
  h.handlers.get("disk-low")!({ title: "", body: "", automaticOff: true });
  const turnOn = h.warning.mock.calls[0]![1].actions[0].onClick;
  h.cleanUpFromNowOn.mockResolvedValueOnce(false);
  await act(async () => turnOn());
  expect(h.success).toHaveBeenLastCalledWith("Automatic cleanup is on", expect.objectContaining({ id: "disk-low:" }));
  h.cleanUpFromNowOn.mockRejectedValueOnce(new Error("no answer"));
  await act(async () => turnOn());
  expect(h.error).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ description: "no answer" }));
});
