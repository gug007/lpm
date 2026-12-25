// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobInfo } from "../jobsFormat";
import { useJobStops } from "./useJobStops";

const bridge = vi.hoisted(() => ({ StopJobRun: vi.fn(async (..._args: unknown[]) => undefined as unknown) }));
const toasts = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("../../bridge/commands", () => bridge);
vi.mock("../notifications/toast", () => ({ toast: toasts }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shared: JobInfo = {
  id: "bump",
  valid: true,
  enabled: true,
  running: true,
  targets: ["web", "api", "docs"],
  liveRuns: [
    { project: "web", since: 10 },
    { project: "api", since: 20 },
  ],
};

let root: Root;
let stops: ReturnType<typeof useJobStops>;
const stopping = () => stops.mark(shared).liveRuns?.map((r) => r.stopping === true);

function Harness() {
  stops = useJobStops();
  return null;
}

beforeEach(async () => {
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

describe("useJobStops", () => {
  it("ends the one run it was asked to", async () => {
    await act(async () => stops.stop(shared, "web"));
    expect(bridge.StopJobRun.mock.calls).toEqual([["web", "bump"]]);
    expect(stopping()).toEqual([true, false]);
  });

  it("ends every run, one starting right now included", async () => {
    await act(async () => stops.stop(shared));
    expect(bridge.StopJobRun.mock.calls.map(([project]) => project)).toEqual(["web", "api", "docs"]);
    expect(stopping()).toEqual([true, true]);
  });

  it("lets go of a stop that didn't get through, and says why", async () => {
    bridge.StopJobRun.mockRejectedValueOnce(new Error("The computer isn't answering"));
    await act(async () => stops.stop(shared, "web"));
    expect(toasts.error).toHaveBeenCalledWith("The computer isn't answering");
    expect(stopping()).toEqual([false, false]);
  });
});
