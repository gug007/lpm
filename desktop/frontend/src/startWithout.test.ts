// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { neededButOff, startsWithout, startWithout } from "./startWithout";
import type { ProjectInfo } from "./types";

vi.mock("../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
const start = vi.hoisted(() => vi.fn());
vi.mock("../bridge/commands", async (original) => ({ ...(await original<object>()), StartWithout: start }));
const error = vi.hoisted(() => vi.fn());
vi.mock("./notifications/toast", () => ({ toast: { error } }));

const defs = [{ name: "db" }, { name: "api", dependsOn: ["db"] }, { name: "web", dependsOn: ["api"] }, { name: "docs" }];
const project = (started: string[] = []) =>
  ({
    name: "shop",
    allServices: defs,
    services: defs.filter((s) => started.includes(s.name)),
    profiles: [{ name: "small", services: ["db", "docs"] }],
  }) as unknown as ProjectInfo;
const all = { profile: "", services: [] };

describe("startsWithout", () => {
  it("starts what needs a service left off, as its port already answers", () => {
    expect(startsWithout(project(), all, ["db"])).toEqual(["api", "web", "docs"]);
  });

  it("keeps to the profile being started", () => {
    expect(startsWithout(project(), { profile: "small", services: [] }, ["db"])).toEqual(["docs"]);
  });

  it("has nothing to start when every service is held, or the one picked", () => {
    expect(startsWithout(project(), { profile: "small", services: [] }, ["db", "docs"])).toEqual([]);
    expect(startsWithout(project(), { profile: "", services: ["db"] }, ["db"])).toEqual([]);
  });

  it("names only what a picked service adds to the ones running", () => {
    expect(startsWithout(project(["api"]), { profile: "", services: ["web"] }, ["db"])).toEqual(["web"]);
  });
});

describe("neededButOff", () => {
  it("finds the service a start left off", () => {
    expect(neededButOff(project(["api", "web"]))).toEqual(["db"]);
    expect(neededButOff(project(["db", "api", "docs"]))).toEqual([]);
  });
});

it("asks for an update where a connected computer doesn't know how", async () => {
  start.mockRejectedValueOnce("Command start_without not found");
  await startWithout("shop", all, ["db"]);
  expect(error).toHaveBeenLastCalledWith(
    "Failed to start shop: Update lpm on that computer to start the other services.",
  );
  start.mockRejectedValueOnce("port 3000 is taken");
  await startWithout("shop", all, ["db"]);
  expect(error).toHaveBeenLastCalledWith("Failed to start shop: port 3000 is taken");
});
