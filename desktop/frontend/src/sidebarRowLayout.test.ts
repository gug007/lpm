import { describe, expect, it } from "vitest";
import { MAX_LINES, addLine, visibleLines } from "./layoutLines";
import {
  DEFAULT_ROW_LAYOUT,
  ROW_PRESET_LABELS,
  layoutShows,
  normalizeRowLayout,
  presetLines,
  presetOf,
  removeLine,
  type RowPresetId,
} from "./sidebarRowLayout";

describe("normalizeRowLayout", () => {
  it("is the classic row when nothing is saved", () => {
    expect(normalizeRowLayout(undefined)).toEqual(DEFAULT_ROW_LAYOUT);
    expect(normalizeRowLayout({})).toEqual(DEFAULT_ROW_LAYOUT);
    expect(presetOf(normalizeRowLayout(undefined).lines)).toBe("today");
  });

  it("leaves the open agents count off until it is placed", () => {
    const presets = (Object.keys(ROW_PRESET_LABELS) as RowPresetId[]).map((id) => ({ ...DEFAULT_ROW_LAYOUT, lines: presetLines(id) }));
    const saved = normalizeRowLayout({ lines: [{ left: ["alert"], right: ["pr"] }], linkNames: false });
    expect([...presets, saved].some((l) => layoutShows(l, "agents"))).toBe(false);
    const placed = normalizeRowLayout({ lines: [{ left: [], right: ["agents"] }], linkNames: false });
    expect(layoutShows(placed, "agents")).toBe(true);
  });

  it("drops unknown details, repeats and lines past the fourth", () => {
    const layout = normalizeRowLayout({
      lines: [
        { left: ["alert", "nope", "pr"], right: ["pr", "origin"] },
        { left: ["alert", "branch"], right: [] },
        { left: [], right: [] },
        { left: [], right: [] },
        { left: ["version"], right: [] },
      ],
      hideDefaultBranch: true,
      changesSince: "branch",
      prStateWord: "yes",
    });
    expect(layout.lines).toHaveLength(MAX_LINES);
    expect(layout.lines[0]).toEqual({ left: ["alert", "pr"], right: ["origin"] });
    expect(layout.lines[1]).toEqual({ left: ["branch"], right: [] });
    expect(layout.changesSince).toBe("branch");
    expect(layout.prStateWord).toBe(false);
    expect(layout.hideDefaultBranch).toBe(true);
  });

  it("gives a preset saved before links its Links detail, once", () => {
    const oldClassic = { lines: [{ left: ["alert"], right: ["origin"] }, { left: ["status"], right: [] }] };
    const upgraded = normalizeRowLayout(oldClassic);
    expect(upgraded.lines[0].left).toEqual(["alert", "links"]);
    expect(presetOf(upgraded.lines)).toBe("today");
    const linksTakenOff = normalizeRowLayout({ ...oldClassic, linkNames: false });
    expect(linksTakenOff.lines[0].left).toEqual(["alert"]);
    const custom = normalizeRowLayout({ lines: [{ left: ["branch"], right: [] }] });
    expect(custom.lines).toEqual([{ left: ["branch"], right: [] }]);
  });

  it("gives a layout saved before Review the detail once, right after Checks", () => {
    const oldTwo = {
      lines: [
        { left: ["alert"], right: ["pr", "checks", "origin"] },
        { left: ["status", "branch", "changes"], right: ["commit"] },
      ],
    };
    const upgraded = normalizeRowLayout(oldTwo);
    expect(upgraded.lines[0]).toEqual({ left: ["alert", "links"], right: ["pr", "checks", "review", "origin"] });
    expect(presetOf(upgraded.lines)).toBe("two");
    const custom = normalizeRowLayout({ lines: [{ left: ["checks"], right: [] }], linkNames: false });
    expect(custom.lines).toEqual([{ left: ["checks", "review"], right: [] }]);
    const reviewTakenOff = normalizeRowLayout({ ...custom, lines: [{ left: ["checks"], right: [] }] });
    expect(reviewTakenOff.lines).toEqual([{ left: ["checks"], right: [] }]);
    const noChecks = normalizeRowLayout({ lines: [{ left: ["branch"], right: [] }], linkNames: false });
    expect(noChecks.lines).toEqual([{ left: ["branch"], right: [] }]);
  });

  it("always keeps line 1", () => {
    expect(normalizeRowLayout({ lines: [] }).lines).toEqual([{ left: [], right: [] }]);
  });
});

describe("lines", () => {
  it("adds up to four lines and never removes line 1", () => {
    let lines = presetLines("today");
    lines = addLine(addLine(addLine(lines)));
    expect(lines).toHaveLength(4);
    expect(removeLine(lines, 0)).toHaveLength(4);
    expect(removeLine(lines, 1)[1]).toEqual({ left: [], right: [] });
  });

  it("shows line 1 always and a lower line only with something to say", () => {
    const lines = presetLines("three");
    const shown = visibleLines(lines, (d) => d === "pr" || d === "files", true);
    expect(shown).toEqual([
      { left: [], right: ["pr"] },
      { left: ["files"], right: [] },
    ]);
    expect(visibleLines(lines, () => false, true)).toEqual([{ left: [], right: [] }]);
  });
});
