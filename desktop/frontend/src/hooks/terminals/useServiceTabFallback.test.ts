import { describe, expect, it } from "vitest";
import { ALL_SERVICES, makePaneLeaf, makeTerminal, type PaneLeaf } from "../../paneTree";
import { serviceTabFallback } from "./useServiceTabFallback";

function pane(activeServiceName?: string, withTab = false): PaneLeaf {
  return { ...makePaneLeaf("p1", withTab ? [makeTerminal("t1", "Terminal 1")] : []), activeServiceName };
}

describe("serviceTabFallback", () => {
  it("moves off a service the new start left out", () => {
    expect(serviceTabFallback(pane("web"), ["api"])).toBe("api");
    expect(serviceTabFallback(pane("web"), ["db", "api"])).toBe("db");
  });

  it("moves off All when one service runs", () => {
    expect(serviceTabFallback(pane(ALL_SERVICES), ["api"])).toBe("api");
  });

  it("shows a service when the pane remembers none", () => {
    expect(serviceTabFallback(pane(), ["api"])).toBe("api");
  });

  it("keeps a service that runs, and All over several", () => {
    expect(serviceTabFallback(pane("web"), ["api", "web"])).toBeNull();
    expect(serviceTabFallback(pane(ALL_SERVICES), ["api", "web"])).toBeNull();
  });

  it("leaves a pane with a terminal tab alone", () => {
    expect(serviceTabFallback(pane("web", true), ["api"])).toBeNull();
  });

  it("waits while nothing runs, so the remembered service comes back", () => {
    expect(serviceTabFallback(pane("web"), [])).toBeNull();
  });
});
