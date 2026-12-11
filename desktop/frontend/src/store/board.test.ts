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
    expect(board.getState()).toMatchObject({ scope: "all", sort: "manual", hidden: ["seen"], rows, kind: "terminal" });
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
