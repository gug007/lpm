import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeTerminal, terminalDisplayLabel, type TabFork } from "../../paneTree";

const mocks = vi.hoisted(() => ({ AgentSessionTitle: vi.fn(), AgentForkTitle: vi.fn() }));
vi.mock("../../../bridge/commands", () => mocks);

import { awaitsForkName, lookUpSessionTitle } from "./sessionTitleLookup";

const session = { provider: "claude" as const, sessionId: "s2" };
const fork: TabFork = { label: "Update the API reference", at: 1_000, n: 2 };
const tab = (forkOf?: TabFork) => makeTerminal("t", "Claude", { agentSession: session, ...(forkOf && { forkOf }) });
const find = (forkOf?: TabFork) => lookUpSessionTitle("docs", tab(forkOf), session);

beforeEach(() => {
  mocks.AgentSessionTitle.mockReset().mockResolvedValue("Update the API reference");
  mocks.AgentForkTitle.mockReset().mockResolvedValue(null);
});

describe("lookUpSessionTitle", () => {
  it("goes by the agent's title, and asks nothing more for a tab that's no fork", async () => {
    expect(await find()).toEqual({ title: "Update the API reference" });
    expect(mocks.AgentForkTitle).not.toHaveBeenCalled();
  });

  it("keeps a fork's shared title until something is asked in it", async () => {
    expect(await find(fork)).toEqual({ title: "Update the API reference" });
    expect(mocks.AgentForkTitle).toHaveBeenCalledWith("docs", "claude", "s2", 1_000);
    mocks.AgentForkTitle.mockRejectedValue(new Error("unknown command"));
    expect(await find(fork)).toEqual({ title: "Update the API reference" });
  });

  it("names a fork after what's asked in it, mark and number kept", async () => {
    mocks.AgentForkTitle.mockResolvedValue("One page per endpoint");
    const found = await find(fork);
    expect(found?.title).toBe("One page per endpoint");
    const named = { ...tab(found?.forkOf), sessionTitle: found?.title };
    expect(terminalDisplayLabel(named)).toBe("One page per endpoint · fork 2");
    expect(named.forkOf?.label).toBe("Update the API reference");
    expect(awaitsForkName(named)).toBe(false);

    mocks.AgentForkTitle.mockClear();
    expect(await find(found?.forkOf)).toEqual({ title: "One page per endpoint" });
    expect(mocks.AgentForkTitle).not.toHaveBeenCalled();
  });

  it("lets a name the agent takes on later win, and a cleared chat start over", async () => {
    const asked = { title: "One page per endpoint", session: "s2", over: "Update the API reference" };
    mocks.AgentSessionTitle.mockResolvedValue("Endpoints");
    expect(await find({ ...fork, asked })).toEqual({ title: "Endpoints" });
    expect(await find({ ...fork, asked: { ...asked, session: "s1" } })).toEqual({ title: "Endpoints" });
  });

  it("takes the shared title that comes late for what it is", async () => {
    const asked = { title: "One page per endpoint", session: "s2" };
    expect(await find({ ...fork, asked })).toEqual({
      title: "One page per endpoint",
      forkOf: { ...fork, asked: { ...asked, over: "Update the API reference" } },
    });
  });
});
