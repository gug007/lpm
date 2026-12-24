// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "lpm-board";

async function load(saved: unknown) {
  localStorage.setItem(KEY, JSON.stringify(saved));
  vi.resetModules();
  return (await import("./board")).useBoard;
}

beforeEach(() => localStorage.clear());

describe("the saved preview height", () => {
  it.each([
    ["small", 5],
    ["medium", 8],
    ["large", 15],
  ])("carries a height saved as %s over to %i lines", async (size, rows) => {
    const board = await load({ scope: "all", sort: "manual", hidden: ["seen"], size, kind: "terminal" });
    expect(board.getState()).toMatchObject({ hidden: ["seen"], rows, kind: "terminal" });
  });

  it("keeps a custom height for the next start", async () => {
    const board = await load({});
    board.getState().setRows(22);
    expect(JSON.parse(localStorage.getItem(KEY)!).rows).toBe(22);
    expect((await load(JSON.parse(localStorage.getItem(KEY)!))).getState().rows).toBe(22);
  });

  it.each([
    [{ rows: 900 }, 40],
    [{ rows: 0 }, 3],
    [{ rows: "tall" }, 8],
    [{ size: "huge" }, 8],
  ])("reads %j as a height it can draw", async (saved, rows) => {
    expect((await load(saved)).getState().rows).toBe(rows);
  });
});

describe("the projects and the cards' order", () => {
  it("are every project's, waiting agents first, to begin with", async () => {
    expect((await load({})).getState()).toMatchObject({ scope: "all", sort: "status" });
  });

  it("start that way for a save from before too, as it holds the old defaults picked or not", async () => {
    const saved = { version: 2, scope: "project", sort: "manual", hidden: ["idle"], rows: 12, kind: "terminal" };
    expect((await load(saved)).getState()).toMatchObject({ scope: "all", sort: "status", hidden: ["idle"], rows: 12 });
  });

  it("stay as picked from then on", async () => {
    const board = await load({});
    board.getState().setScope("project");
    board.getState().setSort("manual");
    const again = await load(JSON.parse(localStorage.getItem(KEY)!));
    expect(again.getState()).toMatchObject({ scope: "project", sort: "manual" });
  });
});

describe("the layout", () => {
  it("is the grid to begin with, and for a save from before lanes", async () => {
    expect((await load({})).getState().layout).toBe("grid");
    expect((await load({ scope: "all", sort: "manual", hidden: [], rows: 8, kind: "chat" })).getState().layout).toBe("grid");
    expect((await load({ layout: "columns" })).getState().layout).toBe("grid");
  });

  it("keeps Lanes once it's picked", async () => {
    const board = await load({});
    board.getState().setLayout("lanes");
    expect((await load(JSON.parse(localStorage.getItem(KEY)!))).getState().layout).toBe("lanes");
  });
});

describe("folded lanes", () => {
  it("are none to begin with, and for a save from before folding", async () => {
    expect((await load({})).getState().folded).toEqual([]);
    expect((await load({ version: 2, layout: "lanes" })).getState().folded).toEqual([]);
  });

  it("stay folded for the next start, until they're opened", async () => {
    const board = await load({});
    board.getState().toggleFold("done");
    board.getState().toggleFold("working");
    const next = await load(JSON.parse(localStorage.getItem(KEY)!));
    expect(next.getState().folded).toEqual(["working", "done"]);
    next.getState().toggleFold("up-next");
    expect(next.getState().folded).toEqual(["up-next", "working", "done"]);
    next.getState().toggleFold("up-next");
    next.getState().toggleFold("working");
    expect((await load(JSON.parse(localStorage.getItem(KEY)!))).getState().folded).toEqual(["done"]);
  });

  it("never hold Needs you, or a lane this version doesn't have", async () => {
    const board = await load({ folded: ["needs-you", "qa", "ship"] });
    expect(board.getState().folded).toEqual(["ship"]);
    board.getState().toggleFold("needs-you");
    expect(board.getState().folded).toEqual(["ship"]);
  });
});
