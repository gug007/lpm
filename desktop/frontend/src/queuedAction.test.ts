import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getProject: vi.fn() }));
vi.mock("../bridge/commands", () => ({ GetProject: mocks.getProject }));

import { actionFromConfig } from "./queuedAction";

const hello = { name: "hello", label: "Hello", cmd: "echo hello", confirm: false };

describe("actionFromConfig", () => {
  beforeEach(() => {
    mocks.getProject.mockReset();
  });

  it("finds an action the config has just gained", async () => {
    mocks.getProject.mockResolvedValue({ name: "docs", actions: [hello] });
    expect((await actionFromConfig("docs", "hello"))?.cmd).toBe("echo hello");
    expect(mocks.getProject).toHaveBeenCalledWith("docs");
  });

  it("finds nothing when the config has no such action, or can't be read", async () => {
    mocks.getProject.mockResolvedValue({ name: "docs", actions: [hello] });
    expect(await actionFromConfig("docs", "bye")).toBeNull();
    mocks.getProject.mockRejectedValue(new Error("invalid YAML"));
    expect(await actionFromConfig("docs", "hello")).toBeNull();
  });
});
