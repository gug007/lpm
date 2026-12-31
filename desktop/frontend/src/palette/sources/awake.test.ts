import { describe, expect, it, vi } from "vitest";
import { keepAwakeNow } from "../../keepAwake";
import { flatRows, searchPalette } from "../search";
import { awakeItems, awakeTimeItem } from "./awake";
import { settingItems } from "./settings";

const NOW = new Date(2026, 11, 28, 15, 32).getTime();
const at = (mode: string, more = {}) => keepAwakeNow({ mode, active: mode !== "off", ...more });
const titles = (mode: string) => awakeItems(at(mode), { set: vi.fn() }, NOW).map((i) => i.title);

describe("awakeItems", () => {
  it("offers Keep awake's choices, and Off only while it is on", () => {
    expect(titles("off")).toEqual([
      "Keep awake for 1 hour",
      "Keep awake while agents work",
      "Keep awake until I turn it off",
    ]);
    expect(titles("agents")).toHaveLength(4);
    expect(awakeItems(null, { set: vi.fn() }, NOW)).toEqual([]);
    expect(awakeItems(at("off", { supported: false }), { set: vi.fn() }, NOW)).toEqual([]);
  });

  it("says which one is on", () => {
    const on = awakeItems(at("agents"), { set: vi.fn() }, NOW).filter((i) => i.detail === "On now");
    expect(on.map((i) => i.id)).toEqual(["awake:agents"]);
  });

  it("comes first for awake, sleep and caffeinate, in the menu's order", () => {
    const settings = settingItems(
      [{ kind: "row", tab: "general", id: "x", label: "Keep awake on battery", keywords: ["sleep", "caffeinate"] } as never],
      { row: vi.fn(), view: vi.fn() },
    );
    const items = [...settings, ...awakeItems(at("agents"), { set: vi.fn() }, NOW)];
    for (const word of ["awake", "sleep", "caffeinate"]) {
      const found = flatRows(searchPalette(items, word, "all")).map((r) => r.item.id);
      expect(found).toEqual(["awake:60", "awake:agents", "awake:always", "awake:off", "setting:x"]);
    }
  });

  it("applies the choice", () => {
    const set = vi.fn();
    for (const item of awakeItems(at("agents"), { set }, NOW)) item.open.run();
    expect(set.mock.calls).toEqual([["timed", 60], ["agents"], ["always"], ["off"]]);
  });
});

describe("awakeTimeItem", () => {
  it("reads a length and a time of day", () => {
    const set = vi.fn();
    const length = awakeTimeItem("awake 45m", { set }, NOW)!;
    expect(length.title).toBe("Keep awake for 45 min");
    length.open.run();
    expect(set).toHaveBeenLastCalledWith("timed", 45);
    awakeTimeItem("Awake 18:00", { set }, NOW)!.open.run();
    expect(set).toHaveBeenLastCalledWith("timed", 148);
    expect(awakeTimeItem("caffeinate for 1h 30m", { set }, NOW)!.title).toBe("Keep awake for 1 h 30 min");
    expect(flatRows(searchPalette([length], "awake 45m", "all"))).toHaveLength(1);
  });

  it("leaves anything else alone", () => {
    for (const query of ["awake", "awake 45", "awake on battery", "45m", "keep"]) {
      expect(awakeTimeItem(query, { set: vi.fn() }, NOW)).toBeNull();
    }
  });
});
