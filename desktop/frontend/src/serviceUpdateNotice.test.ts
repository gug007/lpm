import { beforeEach, expect, it, vi } from "vitest";
import type { ServiceInfo } from "./types";

const disk = vi.hoisted(() => ({ services: [] as unknown[] }));
const restartService = vi.hoisted(() => vi.fn());
const success = vi.hoisted(() => vi.fn());
const store = vi.hoisted(() => ({ projects: [] as unknown[] }));
vi.mock("../bridge/commands", () => ({ GetProject: async () => ({ allServices: disk.services }) }));
vi.mock("./notifications/toast", () => ({ toast: { success } }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ ...store, restartService }) } }));

import { isServiceLive, noticeServiceUpdated, processChanged } from "./serviceUpdateNotice";

const web = { name: "web", cmd: "vite", cwd: "apps/web", port: 3000, env: { A: "1", B: "2" } } as ServiceInfo;

beforeEach(() => {
  success.mockReset();
  restartService.mockReset();
});

it("counts only what the process runs with", () => {
  for (const change of [{ cmd: "next dev" }, { cwd: "" }, { port: 3001 }, { env: { A: "1" } }]) {
    expect(processChanged(web, { ...web, ...change })).toBe(true);
  }
  expect(processChanged(web, { ...web, env: { B: "2", A: "1" } })).toBe(false);
  expect(processChanged(web, { ...web, name: "site", dependsOn: ["api"], portConflict: "free", cmdWindows: "vite.cmd" })).toBe(false);
  expect(processChanged({ ...web, env: undefined }, { ...web, env: {} })).toBe(false);
});

it("offers to restart only the service that still runs with its old settings", async () => {
  disk.services = [{ ...web, port: 3001 }];
  await noticeServiceUpdated("shop", web, "web", true);
  const [title, options] = success.mock.calls[0];
  expect(title).toBe("Service updated");
  expect(options.description).toBe("web still runs with its old settings.");
  expect(options.action.label).toBe("Restart web");
  options.action.onClick();
  expect(restartService).toHaveBeenCalledWith("shop", "web");
});

it("says no more than that when nothing the process uses changed, or it isn't running", async () => {
  disk.services = [web];
  await noticeServiceUpdated("shop", web, "web", true);
  disk.services = [{ ...web, port: 3001 }];
  await noticeServiceUpdated("shop", web, "web", false);
  expect(success.mock.calls).toEqual([["Service updated"], ["Service updated"]]);
});

it("offers no restart under a new name, which its process doesn't have yet", async () => {
  disk.services = [{ ...web, name: "site", cmd: "next dev" }];
  await noticeServiceUpdated("shop", web, "site", true);
  const options = success.mock.calls[0][1];
  expect(options.action).toBeUndefined();
  expect(options.description).toContain("web still runs with its old settings");
});

it("takes a crashed or stopped service as not running", () => {
  store.projects = [{ name: "shop", running: true, services: [{ name: "web" }, { name: "api", exited: true, exitCode: 1 }] }];
  expect(isServiceLive("shop", "web")).toBe(true);
  expect(isServiceLive("shop", "api")).toBe(false);
  expect(isServiceLive("shop", "worker")).toBe(false);
  store.projects = [{ name: "shop", running: false, services: [] }];
  expect(isServiceLive("shop", "web")).toBe(false);
});
