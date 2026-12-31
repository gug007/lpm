// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  success: vi.fn(),
  hasText: vi.fn(() => true),
  select: vi.fn(),
}));

vi.mock("./hooks/useAIPicker", () => ({ checkAICLIs: mocks.check }));
vi.mock("./notifications/toast", () => ({ toast: { success: mocks.success } }));
vi.mock("./store/composerDrafts", () => ({ hasComposerText: mocks.hasText }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ selectProject: mocks.select }) } }));

import { newTabBoxShown, watchAgentInstall } from "./agentInstall";
import { useLaunchpadSeed } from "./store/launchpadSeed";
import { useMissingAgents } from "./store/missingAgents";

const without = (...agents: string[]) => ({ missing: agents.map((agent) => ({ agent, install: "x" })) });
const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  mocks.check.mockResolvedValue(without("codex", "gemini"));
});

afterEach(async () => {
  mocks.check.mockResolvedValue(without());
  await later(5_000);
  vi.useRealTimers();
  vi.clearAllMocks();
  useMissingAgents.setState({ byMachine: {} });
});

describe("watching an install", () => {
  it("says the agent is there once it is, and stops looking", async () => {
    watchAgentInstall("shop", "codex");
    await later(9_000);
    expect(mocks.success).not.toHaveBeenCalled();
    mocks.check.mockResolvedValue(without("gemini"));
    await later(3_000);
    expect(useMissingAgents.getState().byMachine[""]).toEqual(without("gemini").missing);
    expect(mocks.success).toHaveBeenCalledWith(
      "Codex is installed",
      expect.objectContaining({ description: "The task you wrote is still in the new tab box." }),
    );
    const asked = mocks.check.mock.calls.length;
    await later(30_000);
    expect(mocks.check).toHaveBeenCalledTimes(asked);

    mocks.success.mock.calls[0][1].action.onClick();
    expect(mocks.select).toHaveBeenCalledWith("shop");
    expect(useLaunchpadSeed.getState().seed).toMatchObject({ projectName: "shop", agent: "codex", text: "" });
  });

  it("says nothing while the project's box is open to show it", async () => {
    const closed = newTabBoxShown("shop");
    watchAgentInstall("shop", "codex");
    mocks.check.mockResolvedValue(without());
    await later(3_000);
    expect(mocks.success).not.toHaveBeenCalled();
    closed();
  });

  it("keeps looking after a check that fails, and gives up in the end", async () => {
    mocks.check.mockRejectedValue(new Error("offline"));
    watchAgentInstall("shop", "codex");
    await later(21 * 60_000);
    const asked = mocks.check.mock.calls.length;
    expect(asked).toBeGreaterThan(100);
    await later(60_000);
    expect(mocks.check).toHaveBeenCalledTimes(asked);
    expect(mocks.success).not.toHaveBeenCalled();
  });
});
