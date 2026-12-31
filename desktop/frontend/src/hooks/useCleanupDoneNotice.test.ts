// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DiskItem } from "../diskItems";

const h = vi.hoisted(() => ({
  toast: { success: vi.fn(), warning: vi.fn(), dismiss: vi.fn(), error: vi.fn() },
  openMainView: vi.fn(),
  cleanItem: vi.fn(),
}));
vi.mock("../notifications/toast", () => ({ toast: h.toast }));
vi.mock("../openMainView", () => ({ openMainView: h.openMainView }));
vi.mock("../peer/aliasFor", () => ({ aliasFor: async () => "Studio" }));
vi.mock("../machineWords", () => ({ MACHINE: { thisMachine: "this Mac" } }));
vi.mock("../diskApi", () => ({
  cleanItem: h.cleanItem,
  noteCleaned: async () => {},
  readDisk: async () => ({ free: 219e9, total: 500e9, clones: true }),
  readOutlook: async () => null,
}));

import { useDisk } from "../store/disk";
import { useCleanupDoneNotice } from "./useCleanupDoneNotice";

const item: DiskItem = { id: "build/web", group: "build", name: "web", project: "web", bytes: 5e9, usedAt: null, tick: true };
const fresh = useDisk.getState();
const clean = (machine = "") => act(() => useDisk.getState().cleanThese(machine, [item, { ...item, id: "build/api" }]));
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useDisk.setState(fresh, true);
  h.cleanItem.mockResolvedValue({ freed: 5e9, problem: null });
  root = createRoot(document.createElement("div"));
  act(() => root.render(createElement(() => (useCleanupDoneNotice(), null))));
});
afterEach(() => act(() => root.unmount()));

it("tells once what a cleanup nobody watched freed, and leads to it", async () => {
  await clean();
  expect(h.toast.success).toHaveBeenCalledTimes(1);
  const [title, options] = h.toast.success.mock.calls[0]!;
  expect(title).toBe("Freed 10 GB");
  expect(options.description).toBe("Your cleanup is done. 219 GB is free on this Mac now.");
  options.action.onClick();
  expect(h.openMainView).toHaveBeenCalledWith("disk");
  expect(useDisk.getState().run?.over).toBe(true);
});

it("warns when something stayed, by the computer's name", async () => {
  h.cleanItem.mockResolvedValueOnce({ freed: 0, problem: "In use" });
  await clean("abcd1234");
  expect(h.toast.success).not.toHaveBeenCalled();
  expect(h.toast.warning.mock.calls[0]![1].description).toBe(
    "Your cleanup is done. One thing couldn't be fully cleaned. 219 GB is free on Studio now.",
  );
});

it("says nothing while the page or a bar shows it", async () => {
  useDisk.setState({ pages: 1, checkedAt: Date.now() });
  await clean();
  useDisk.getState().finish();
  useDisk.setState({ pages: 0 });
  const stop = useDisk.getState().watch();
  await clean();
  stop();
  expect(h.toast.success).not.toHaveBeenCalled();
});
