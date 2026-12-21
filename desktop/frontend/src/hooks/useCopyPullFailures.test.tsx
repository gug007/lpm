// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (payload: unknown) => void>(),
  warning: vi.fn(),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, fn: (payload: unknown) => void) => {
    mocks.handlers.set(name, fn);
    return () => mocks.handlers.delete(name);
  },
}));
vi.mock("../notifications/toast", () => ({ toast: { warning: mocks.warning } }));
vi.mock("../store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "shop", label: "Shop front" }] }) },
}));

import { useCopyPullFailures } from "./useCopyPullFailures";

function Probe() {
  useCopyPullFailures();
  return null;
}

describe("useCopyPullFailures", () => {
  beforeEach(async () => {
    mocks.warning.mockClear();
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => createRoot(document.createElement("div")).render(<Probe />));
  });

  const send = (payload: unknown) => mocks.handlers.get("copy-pull-failed")?.(payload);

  it("names the original and says why the copy is behind", () => {
    send({ project: "shop", message: "origin didn't answer." });
    expect(mocks.warning).toHaveBeenCalledWith("Couldn't pull the latest changes into a copy of Shop front", {
      description: "origin didn't answer.",
    });
  });

  it("stays quiet about a payload without a reason", () => {
    send({ project: "shop" });
    send(null);
    expect(mocks.warning).not.toHaveBeenCalled();
  });
});
