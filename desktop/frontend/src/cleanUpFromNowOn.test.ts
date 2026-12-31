import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  now: vi.fn(),
  invoke: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
  own: undefined as unknown,
}));
vi.mock("../bridge/commands", () => ({
  DiskAutoNow: h.now,
  PeerInvoke: h.invoke,
  PeerSettingsGet: h.get,
  PeerSettingsSet: h.set,
}));
vi.mock("./store/settings", () => ({
  settingsFromFile: (raw: unknown) => raw,
  useSettingsStore: { getState: () => ({ autoCleanup: h.own, update: h.update }) },
}));

import { cleanUpFromNowOn } from "./cleanUpFromNowOn";

beforeEach(() => vi.clearAllMocks());

it("turns it on as it was set up here, then cleans", async () => {
  h.own = { on: false, every: "day", unusedDays: 7, belowGb: 50 };
  h.now.mockResolvedValue(true);
  expect(await cleanUpFromNowOn("")).toBe(true);
  expect(h.update).toHaveBeenCalledWith({ autoCleanup: { on: true, every: "day", unusedDays: 7, belowGb: 50 } });
});

it("does so on the connected computer the alert is about", async () => {
  h.get.mockResolvedValue({});
  h.invoke.mockResolvedValue(false);
  expect(await cleanUpFromNowOn("aaaaaaaa")).toBe(false);
  expect(h.set).toHaveBeenCalledWith("aaaaaaaa", { autoCleanup: { on: true, every: "week", unusedDays: 3, belowGb: 100 } });
  expect(h.invoke).toHaveBeenCalledWith("aaaaaaaa", "disk_auto_now", {});
  expect(h.now).not.toHaveBeenCalled();
});
