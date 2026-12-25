import { describe, expect, it } from "vitest";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { createStopKeys, STOP_LANDS_MS, stopVerdict } from "./stopKeys";

const agent = (state: string, since: number | null = null) => ({ state, since }) as unknown as PaneAgentStatus;

describe("stopVerdict", () => {
  it("waits while the turn the key reached still runs", () => {
    expect(stopVerdict(100, agent("working", 50), 200)).toBe("waiting");
  });

  it("takes silence soon after the key for a stop, and Done for an ending of its own", () => {
    expect(stopVerdict(100, null, 200)).toBe("stopped");
    expect(stopVerdict(100, agent("done"), 200)).toBe("went-on");
    expect(stopVerdict(100, null, 101 + STOP_LANDS_MS)).toBe("went-on");
  });

  it("sees a turn that started after the key as proof the last one stopped", () => {
    expect(stopVerdict(100, agent("working", 150), 200)).toBe("stopped");
  });
});

describe("createStopKeys", () => {
  it("says each stopped tab once, and only the ones a key was sent to", () => {
    const keys = createStopKeys();
    keys.press("web", "h1", 100);
    keys.press("web", "h2", 100);
    const agentOf = (_: string, key: string) => (key === "h2" ? agent("working", 50) : null);
    expect(keys.stopped(agentOf, 200)).toEqual(["h1"]);
    expect(keys.stopped(agentOf, 200)).toEqual([]);
  });
});
