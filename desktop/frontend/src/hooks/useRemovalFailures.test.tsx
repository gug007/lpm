// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  error: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: (payload: unknown) => void) => {
    mocks.handlers.set(name, fn);
    return () => mocks.handlers.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { error: mocks.error } }));
vi.mock("../store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "shop", label: "Shop front" }] }) },
}));

import { useRemovalFailures } from "./useRemovalFailures";

function Probe() {
  useRemovalFailures();
  return null;
}

describe("useRemovalFailures", () => {
  beforeEach(async () => {
    mocks.error.mockClear();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => createRoot(document.createElement("div")).render(<Probe />));
  });

  const send = (payload: unknown) => mocks.handlers.get("project-removal-failed")?.(payload);

  it("names the project that stayed and says why", () => {
    send({ name: "shop", message: "Git keeps this worktree locked." });
    expect(mocks.error).toHaveBeenCalledWith("Couldn't delete Shop front", {
      id: "project-removal-failed:shop",
      description: "Git keeps this worktree locked.",
    });
  });

  it("stays quiet about a payload without a reason", () => {
    send({ name: "shop" });
    send(null);
    expect(mocks.error).not.toHaveBeenCalled();
  });
});
