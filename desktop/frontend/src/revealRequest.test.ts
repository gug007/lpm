import { beforeEach, describe, expect, it, vi } from "vitest";

const revealed = vi.hoisted(() => [] as unknown[][]);

vi.mock("./revealTerminal", () => ({
  revealTerminal: vi.fn(async (project: string, id: string, raise: boolean) => {
    revealed.push([project, id, raise]);
    return project === "side" ? "own" : "main";
  }),
}));

import { listTabNames } from "./tabNames";
import { answerReveal, type RevealTabRequest } from "./revealRequest";

const ask = (over: Partial<RevealTabRequest>): RevealTabRequest => ({
  project: "lpm",
  tab: "t2",
  live: false,
  raise: true,
  ...over,
});

let stopListing: (() => void) | undefined;

describe("lpm focus in the window", () => {
  beforeEach(() => {
    revealed.length = 0;
    stopListing?.();
    stopListing = listTabNames("lpm", async () => [
      { id: "t1", names: ["Docs", "Docs"] },
      { id: "t2", names: ["pi", "Terminal 1"] },
      { id: "t3", names: ["Builder", "Builder"] },
      { id: "t4", names: ["builder", "builder"] },
    ]);
  });

  it("shows a tab by its id or its name", async () => {
    expect(await answerReveal(ask({ tab: "t1" }))).toEqual({
      ok: true,
      result: "shown",
      tab: "t1",
      name: "Docs",
      window: "main",
    });
    expect(await answerReveal(ask({ tab: "docs", raise: false }))).toMatchObject({ ok: true, tab: "t1" });
    expect(revealed).toEqual([
      ["lpm", "t1", true],
      ["lpm", "t1", false],
    ]);
  });

  it("knows a tab by its strip name, as lpm close does", async () => {
    expect(await answerReveal(ask({ tab: "PI" }))).toMatchObject({
      ok: true,
      tab: "t2",
      name: "pi",
    });
    expect(await answerReveal(ask({ tab: "Terminal 1" }))).toMatchObject({
      ok: true,
      tab: "t2",
    });
  });

  it("lists the tabs a name could be", async () => {
    const answer = await answerReveal(ask({ tab: "BUILDER" }));
    expect(answer).toEqual({
      ok: false,
      result: "ambiguous",
      tabs: [
        { tab: "t3", name: "Builder" },
        { tab: "t4", name: "builder" },
      ],
    });
    expect(revealed).toEqual([]);
  });

  it("says why nothing was shown", async () => {
    expect(await answerReveal(ask({ tab: "nope" }))).toMatchObject({
      ok: false,
      result: "notFound",
    });
    expect(await answerReveal(ask({ project: "api", tab: "Docs" }))).toEqual({
      ok: false,
      result: "notOpen",
    });
  });

  it("finds a tab by its name in a project open in its own window", async () => {
    const stop = listTabNames("side", async () => [{ id: "s-1", names: ["Docs", "Docs"] }]);
    expect(await answerReveal(ask({ project: "side", tab: "docs", raise: false }))).toMatchObject({
      ok: true,
      tab: "s-1",
      window: "own",
    });
    expect(revealed).toEqual([["side", "s-1", false]]);
    stop();
  });

  it("shows a live tab its window doesn't list here by its id", async () => {
    expect(await answerReveal(ask({ project: "side", tab: "s-1", live: true }))).toMatchObject({
      ok: true,
      tab: "s-1",
      window: "own",
    });
  });
});
