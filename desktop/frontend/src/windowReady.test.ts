// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

const drain = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock("../bridge/commands", () => ({ DrainPendingJobTasks: drain }));

import { reportWindowReady } from "./windowReady";

const ask = () => window.dispatchEvent(new Event("lpm-window-ready"));

afterEach(() => drain.mockReset().mockResolvedValue(undefined));

it("reports once by itself and again each time lpm asks", () => {
  const stop = reportWindowReady();
  expect(drain).toHaveBeenCalledTimes(1);
  ask();
  ask();
  expect(drain).toHaveBeenCalledTimes(3);
  stop();
  ask();
  expect(drain).toHaveBeenCalledTimes(3);
});

it("still answers after a report that failed", async () => {
  drain.mockRejectedValueOnce(new Error("no"));
  const stop = reportWindowReady();
  await Promise.resolve();
  ask();
  expect(drain).toHaveBeenCalledTimes(2);
  stop();
});
