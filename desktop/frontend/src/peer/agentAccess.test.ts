import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PeerClient, PeerHostDevice } from "./usePeerState";

const commands = vi.hoisted(() => ({ PeerAgentFilesSet: vi.fn(), PeerHostSetAgentFiles: vi.fn() }));
vi.mock("../../bridge/commands", () => commands);

import { agentsLevel, agentsSummary, agentWays, setAgentAccess } from "./agentAccess";

const ALL = { agentFiles: "write", agentScope: "home", agentRun: true } as const;
const peer = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "aabbccdd",
  alias: "Studio",
  host: "h",
  port: 1,
  enabled: true,
  connected: true,
  supportsAgentFiles: true,
  supportsAgentExec: true,
  ...over,
});
const device = (over: Partial<PeerHostDevice> = {}): PeerHostDevice => ({ id: "d1", name: "Studio", ...over });

describe("agent access across two computers", () => {
  beforeEach(() => {
    commands.PeerAgentFilesSet.mockReset().mockResolvedValue({});
    commands.PeerHostSetAgentFiles.mockReset().mockResolvedValue({});
  });

  it("is on only when everything is allowed both ways", () => {
    const level = (p: Partial<PeerClient>, d: Partial<PeerHostDevice> | null) =>
      agentsLevel(agentWays(peer(p), d && device(d), true));
    expect(level(ALL, ALL)).toBe("all");
    expect(level({}, {})).toBe("none");
    expect(level(ALL, {})).toBe("some");
    expect(level({ ...ALL, agentScope: "projects" }, ALL)).toBe("some");
    expect(level({ agentRun: true }, null)).toBe("some");
    expect(level(ALL, null)).toBe("all");
  });

  it("leaves out a way that can't be changed now", () => {
    expect(agentWays(peer({ ...ALL, connected: false }), device(), true)).toEqual({ there: null, here: "none" });
    expect(agentWays(peer({ ...ALL, supportsAgentExec: false }), null, true).there).toBeNull();
    expect(agentWays(peer(ALL), device(ALL), false).here).toBeNull();
    expect(agentsLevel({ there: null, here: null })).toBeNull();
  });

  it("says what agents may do, by the ways that are set up", () => {
    const say = (ways: Parameters<typeof agentsSummary>[0], p: PeerClient | null = peer()) =>
      agentsSummary(ways, p, "Studio", "Mac");
    expect(say({ there: "all", here: "all" })).toBe(
      "They can copy files and run commands on either one. lpm asks you first.",
    );
    expect(say({ there: "all", here: null })).toContain("Agents here can copy files");
    expect(say({ there: null, here: "all" })).toContain("Agents on Studio");
    expect(say({ there: "none", here: "none" })).toBe("Off. Agents stay on the Mac you started them on.");

    const neither = { there: null, here: null };
    expect(say(neither)).toContain("newer lpm");
    expect(say(neither, peer({ connected: false }))).toContain("once Studio is connected");
    expect(say(neither, null)).toContain("Turn on Allow control");
  });

  it("sets both ways, and this one even when the other fails", async () => {
    const ways = { there: "none", here: "none" } as const;
    await setAgentAccess(ways, peer(), device(), true);
    expect(commands.PeerAgentFilesSet).toHaveBeenCalledWith("aabbccdd", "write", "home", true);
    expect(commands.PeerHostSetAgentFiles).toHaveBeenCalledWith("d1", "write", "home", true);

    commands.PeerAgentFilesSet.mockRejectedValue("timed out");
    await expect(setAgentAccess(ways, peer(), device(), false)).rejects.toBe("timed out");
    expect(commands.PeerHostSetAgentFiles).toHaveBeenLastCalledWith("d1", "off", undefined, false);
  });

  it("leaves alone a way that can't be changed now", async () => {
    await setAgentAccess({ there: null, here: "all" }, peer({ connected: false }), device(), false);
    expect(commands.PeerAgentFilesSet).not.toHaveBeenCalled();
    expect(commands.PeerHostSetAgentFiles).toHaveBeenCalledTimes(1);
  });
});
