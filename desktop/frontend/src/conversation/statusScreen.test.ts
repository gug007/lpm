import { describe, expect, it } from "vitest";
import { STATUS_CLOSE, STATUS_COLS, STATUS_READ, STATUS_ROWS, STATUS_TABS } from "./statusScreen.fixtures";
import { scrolledIn, showsStatus, statusGroups, statusWindow } from "./statusScreen";

const edge = (row: string, mark: string) => `${row.padEnd(STATUS_COLS - 1)}${mark}`;

describe("statusWindow", () => {
  it("is what's under the tabs, up to the closing line", () => {
    const shown = statusWindow(["⏺ Done.", "▔".repeat(56), STATUS_TABS, "", ...STATUS_ROWS, "", STATUS_CLOSE]);
    expect(shown).toEqual({ body: [...STATUS_ROWS, ""], end: true });
    expect(showsStatus(shown!)).toBe(true);
  });

  it("ends at the closing line however Claude capitalizes it", () => {
    const shown = statusWindow([STATUS_TABS, "", ...STATUS_ROWS, "", "  ←/→ to switch · esc to close"]);
    expect(shown).toEqual({ body: [...STATUS_ROWS, ""], end: true });
  });

  it("takes the scroll marks off a window cut short", () => {
    const rows = [STATUS_TABS, "", edge(STATUS_ROWS[1], "↑"), ...STATUS_ROWS.slice(2, 5), edge(STATUS_ROWS[5], "↓")];
    expect(statusWindow(rows)).toEqual({ body: STATUS_ROWS.slice(1, 6), end: false });
  });

  it("is nothing without the panel, or before its rows are drawn", () => {
    expect(statusWindow(["❯ /status", "─".repeat(20)])).toBeNull();
    expect(showsStatus(statusWindow([STATUS_TABS, "", "  · Loading…"])!)).toBe(false);
  });
});

describe("scrolledIn", () => {
  it("is the rows a scroll brought in", () => {
    expect(scrolledIn(["a", "b", "c", "d"], ["c", "d", "e", "f"])).toEqual(["e", "f"]);
    expect(scrolledIn(["a", "b", "", ""], ["", "", "c"])).toEqual(["c"]);
    expect(scrolledIn(["a", "b"], ["a", "b"])).toEqual([]);
  });

  it("is the whole window when nothing is left in common", () => {
    expect(scrolledIn(["a", "b"], ["c", "d"])).toEqual(["c", "d"]);
  });
});

describe("statusGroups", () => {
  it("reads labels and values, wrapped values whole again", () => {
    expect(statusGroups(STATUS_ROWS, STATUS_COLS)).toEqual(STATUS_READ);
  });

  it("keeps the space between words that end at the edge and fit", () => {
    const rows = ["  Notes:             a value that reaches the edge, ok", "                     done"];
    expect(rows[0].length).toBe(STATUS_COLS - 2);
    expect(statusGroups(rows, STATUS_COLS)[0].rows[0].value).toBe("a value that reaches the edge, ok done");
  });
});
