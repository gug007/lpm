// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { FramedFinder, framedFindScript, isFindPress } from "./pageFinder";

afterEach(() => vi.useRealTimers());

const page = () => {
  const asked: { lpmFind: { id: number; query: string; step: number; stay: boolean } }[] = [];
  const finder = new FramedFinder(() => ({ postMessage: (m: never) => asked.push(m) }) as unknown as Window);
  return { asked, finder };
};

describe("finding text on a framed mini app's page", () => {
  it("asks the page, and reads what it answered", async () => {
    const { asked, finder } = page();
    const found = finder.ask("churn", 1, false);
    expect(asked[0].lpmFind).toMatchObject({ query: "churn", step: 1, stay: false });
    expect(finder.hear({ lpmFound: { id: asked[0].lpmFind.id, found: "[2,7,true]" } })).toBe(true);
    expect(await found).toEqual({ index: 1, count: 7, capped: true });
  });

  it("takes nothing but numbers from the page", async () => {
    const { asked, finder } = page();
    const found = finder.ask("churn", 0, false);
    finder.hear({ lpmFound: { id: asked[0].lpmFind.id, found: '["<b>",7]' } });
    expect(await found).toBeNull();
    expect(finder.hear({ lpmOpen: "https://lpm.cx" })).toBe(false);
    expect(finder.hear(null)).toBe(false);
  });

  it("gives up on a page that doesn't answer", async () => {
    vi.useFakeTimers();
    const { finder } = page();
    const found = finder.ask("churn", 0, false);
    vi.advanceTimersByTime(5000);
    expect(await found).toBeNull();
  });

  it("goes into a page as one script, filled in", () => {
    const script = framedFindScript();
    expect(() => new Function(script)).not.toThrow();
    expect(script).not.toMatch(/__LPM_KEYS|<\/script|<!--/i);
  });

  it("hears Find pressed on the page, and no other key", () => {
    expect(isFindPress({ lpmPageKeys: { secret: "", act: "find" } })).toBe(true);
    expect(isFindPress({ lpmPageKeys: { act: "zoomIn" } })).toBe(false);
    expect(isFindPress("find")).toBe(false);
    expect(isFindPress(null)).toBe(false);
  });
});
