import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ calls: [] as string[], arm: vi.fn(), merge: vi.fn(), error: vi.fn() }));
vi.mock("../bridge/commands", () => ({ ArmCiFixLoop: mocks.arm, MergePullRequestWhenReady: mocks.merge }));
vi.mock("./ciFix", () => ({ fixLaunch: () => ({ action: "claude" }), saveFixPick: vi.fn() }));
vi.mock("./notifications/toast", () => ({ toast: { error: mocks.error } }));

import type { LaunchpadOption } from "./launchpadAgentActions";
import { armShip } from "./shipArm";
import { useCiFixLoops } from "./store/ciFixLoop";

const project = { name: "peer:api", root: "/p/api" };
const pr = { number: 42, title: "Add retries" };
const fix = { id: "claude", label: "Claude", agent: "claude" } as LaunchpadOption;

beforeEach(() => {
  mocks.calls.length = 0;
  mocks.error.mockClear();
  mocks.arm.mockReset().mockImplementation(async () => {
    mocks.calls.push("fix");
    return { project: "api", state: "watching", round: 0 };
  });
  mocks.merge.mockReset().mockImplementation(async () => void mocks.calls.push("merge"));
  useCiFixLoops.setState({ loops: {} });
});

describe("armShip", () => {
  it("does nothing more than the pull request when nothing was picked", async () => {
    await armShip(project, pr, { fix: null, merge: null });
    expect(mocks.calls).toEqual([]);
  });

  it("has the agent wait before the merge does, and never past the rules or without checks", async () => {
    await armShip(project, pr, { fix, merge: { method: "squash" } });
    expect(mocks.calls).toEqual(["fix", "merge"]);
    expect(mocks.arm).toHaveBeenCalledWith("peer:api", "Claude", { action: "claude" });
    expect(mocks.merge).toHaveBeenCalledWith("/p/api", 42, "Add retries", "squash", true, false, true);
    expect(useCiFixLoops.getState().loops["peer:api"]?.state).toBe("watching");
  });

  it("still waits to merge when no agent could be set, and says so", async () => {
    mocks.arm.mockRejectedValueOnce("No agent to fix with.");
    await armShip(project, pr, { fix, merge: { method: "squash" } });
    expect(mocks.error).toHaveBeenCalledOnce();
    expect(mocks.calls).toEqual(["merge"]);
  });
});
