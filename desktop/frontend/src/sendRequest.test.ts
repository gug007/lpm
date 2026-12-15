import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listTabNames } from "./tabNames";
import { answerSend } from "./sendRequest";

let stopListing: (() => void) | undefined;

describe("lpm send in the window", () => {
  beforeEach(() => {
    stopListing = listTabNames("lpm", async () => [
      { id: "t1", names: ["Builder", "Claude"], key: "k1", agent: "claude" },
      { id: "t2", names: ["pi", "Terminal 1"], key: "k2", agent: "" },
      { id: "t3", names: ["Docs", "Docs"], key: "k3", agent: "codex" },
      { id: "t4", names: ["docs", "docs"], key: "k4", agent: "claude" },
    ]);
  });
  afterEach(() => stopListing?.());

  it("finds an agent tab by its id or its name, with its lasting key", async () => {
    const found = { ok: true, result: "found", tab: "t1", name: "Builder", key: "k1", agent: "claude" };
    expect(await answerSend({ project: "lpm", tab: "t1" })).toEqual(found);
    expect(await answerSend({ project: "lpm", tab: "builder" })).toEqual(found);
  });

  it("refuses a tab that runs no agent", async () => {
    expect(await answerSend({ project: "lpm", tab: "pi" })).toEqual({
      ok: false,
      result: "notAgent",
      tab: "t2",
      name: "pi",
    });
  });

  it("says when the name is ambiguous or matches nothing", async () => {
    expect(await answerSend({ project: "lpm", tab: "DOCS" })).toMatchObject({
      ok: false,
      result: "ambiguous",
      tabs: [
        { tab: "t3", name: "Docs" },
        { tab: "t4", name: "docs" },
      ],
    });
    expect(await answerSend({ project: "lpm", tab: "Nope" })).toMatchObject({ ok: false, result: "notFound" });
  });

  it("says when the project's tabs aren't in this window", async () => {
    expect(await answerSend({ project: "other", tab: "t1" })).toEqual({ ok: false, result: "notOpen" });
  });
});
