import { describe, expect, it, vi } from "vitest";
import type { PeerClient } from "./usePeerState";

vi.mock("../../bridge/commands", () => ({}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));

import { configSyncSummary } from "./usePeerSync";

const peer = (over: Partial<PeerClient>): PeerClient => ({
  slug: "aabbccdd",
  alias: "Studio",
  host: "h",
  port: 1,
  enabled: true,
  connected: true,
  pinned: true,
  supportsSync: true,
  supportsSync2: true,
  ...over,
});
const say = (over: Partial<PeerClient>, error: string | null = null) =>
  configSyncSummary(peer(over), { loading: false, items: null, error }, "Studio", "Mac");

describe("configSyncSummary", () => {
  it("says what is kept the same and when it last was", () => {
    expect(say({ autoSync: true, lastSyncAt: Date.now() })).toBe(
      "Projects, settings and skills. Last synced just now.",
    );
    expect(say({})).toBe("Off. Each Mac keeps its own projects, settings and skills.");
  });

  it("says what it waits for", () => {
    expect(say({ autoSync: true, connected: false })).toContain("Waits until");
    expect(say({ connected: false })).toBe("Off. You can turn it on once Studio is connected.");
    expect(say({ supportsSync2: false })).toBe("Needs a newer lpm on Studio.");
    expect(say({ autoSync: true }, "timed out")).toContain("timed out");
  });
});
