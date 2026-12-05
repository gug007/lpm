// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

class FakeHighlight extends Set<Range> {
  constructor(...ranges: Range[]) {
    super(ranges);
  }
}

describe("setFindHighlights", () => {
  let registry: Map<string, FakeHighlight>;

  beforeEach(() => {
    vi.resetModules();
    registry = new Map();
    vi.stubGlobal("CSS", { highlights: registry });
    vi.stubGlobal("Highlight", FakeHighlight);
  });

  afterEach(() => vi.unstubAllGlobals());

  const range = () => document.createRange();

  it("refills the registered highlights instead of swapping them, so the old matches are repainted away", async () => {
    const { setFindHighlights } = await import("./findHighlights");
    const owner = Symbol("find");
    const [t1, t2, tick] = [range(), range(), range()];

    setFindHighlights(owner, [t1, t2], t1);
    const all = registry.get("conversation-find");
    const current = registry.get("conversation-find-current");
    expect([...all!]).toEqual([t2]);
    expect([...current!]).toEqual([t1]);

    setFindHighlights(owner, [tick], tick);
    expect(registry.get("conversation-find")).toBe(all);
    expect(registry.get("conversation-find-current")).toBe(current);
    expect([...all!]).toEqual([]);
    expect([...current!]).toEqual([tick]);

    setFindHighlights(owner, [], null);
    expect(all!.size + current!.size).toBe(0);
  });

  it("puts its highlights back when something else took the name", async () => {
    const { setFindHighlights } = await import("./findHighlights");
    const owner = Symbol("find");
    setFindHighlights(owner, [range()], null);
    const all = registry.get("conversation-find");
    registry.delete("conversation-find");

    setFindHighlights(owner, [range()], null);
    expect(registry.get("conversation-find")).toBe(all);
  });
});
