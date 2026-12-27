import { describe, expect, it } from "vitest";
import {
  DEFAULT_CARD_LAYOUT,
  beyondSidebar,
  cardDetailsFor,
  cardPresetLines,
  cardPresetOf,
  cardView,
  linesFromSidebar,
  narrowLines,
  normalizeCardLayout,
  ownCardLayout,
  removeCardLine,
  retitled,
} from "./boardCardLayout";
import { addLine, visibleLines } from "./layoutLines";
import { normalizeRowLayout, presetLines } from "./sidebarRowLayout";

const classic = normalizeRowLayout(null);
const twoLines = normalizeRowLayout({ lines: presetLines("two"), version: 2, linkNames: false, hideDefaultBranch: false });

describe("a saved card layout", () => {
  it("is the compact card, named by its project, when nothing was saved", () => {
    const card = normalizeCardLayout(undefined);
    expect(card).toEqual(DEFAULT_CARD_LAYOUT);
    expect(cardPresetOf(card)).toBe("compact");
  });

  it("drops what it doesn't know, a detail placed twice and the title's own name", () => {
    const card = normalizeCardLayout({
      title: "task",
      lines: [{ left: ["task", "project", "nope", "alert", "branch"], right: ["branch", "pr"] }],
    });
    expect(card.lines).toEqual([{ left: ["project", "branch"], right: ["pr"] }]);
  });

  it("keeps four lines at most, and one to drop details on", () => {
    const five = Array.from({ length: 5 }, () => ({ left: [], right: [] }));
    expect(normalizeCardLayout({ lines: five }).lines).toHaveLength(4);
    expect(normalizeCardLayout({ lines: [] }).lines).toEqual([{ left: [], right: [] }]);
  });
});

describe("the title", () => {
  it("swaps its name for the other one wherever that sat", () => {
    const lines = cardPresetLines("compact", "project");
    expect(retitled(lines, "task")[0].left).toEqual(["project", "branch", "changes"]);
    expect(retitled(retitled(lines, "task"), "project")).toEqual(lines);
  });

  it("is never a detail the card can place", () => {
    expect(cardDetailsFor("project")).not.toContain("project");
    expect(cardDetailsFor("task")).toContain("project");
  });

  it("keeps the presets recognised whichever name it is", () => {
    const card = normalizeCardLayout({ title: "task", lines: cardPresetLines("two", "task") });
    expect(cardPresetOf(card)).toBe("two");
  });
});

describe("Same as sidebar", () => {
  it("leaves out the project's open agents count", () => {
    const counting = { ...classic, lines: [{ left: ["agents" as const, "links" as const], right: [] }] };
    expect(linesFromSidebar(counting, "project")).toEqual([{ left: ["task", "links"], right: [] }]);
    expect(cardDetailsFor("project")).not.toContain("agents");
  });

  it("draws the sidebar's lines, the other name first and no agent alert", () => {
    expect(linesFromSidebar(classic, "project")).toEqual([
      { left: ["task", "links"], right: ["origin"] },
      { left: ["status"], right: [] },
    ]);
  });

  it("reads the sidebar's options while it follows, and keeps them once made its own", () => {
    const following = { ...DEFAULT_CARD_LAYOUT, followSidebar: true };
    expect(cardPresetOf(following)).toBe("sidebar");
    expect(cardView(following, twoLines).row.hideDefaultBranch).toBe(false);
    const own = ownCardLayout(following, twoLines);
    expect(own.followSidebar).toBe(false);
    expect(own.lines).toEqual(linesFromSidebar(twoLines, "project"));
    expect(own.hideDefaultBranch).toBe(false);
  });
});

describe("what a card draws", () => {
  it("hands the row details alone to what reads them, with changes counted as the sidebar counts them", () => {
    const sidebar = normalizeRowLayout({ ...classic, changesSince: "branch" });
    const view = cardView(DEFAULT_CARD_LAYOUT, sidebar);
    expect(view.row.lines).toEqual([{ left: ["branch", "changes"], right: ["pr", "checks"] }]);
    expect(view.row.changesSince).toBe("branch");
  });

  it("leaves out a line with nothing to say", () => {
    const lines = cardPresetLines("two", "project");
    expect(visibleLines(lines, (d) => d === "task", false)).toEqual([{ left: ["task"], right: [] }]);
  });

  it("looks up only what the sidebar's rows don't", () => {
    const view = cardView(DEFAULT_CARD_LAYOUT, classic);
    expect(beyondSidebar(view.row, twoLines).lines[0].left).toEqual([]);
    expect(beyondSidebar(view.row, classic).lines[0].left).toEqual(["branch", "changes", "pr", "checks"]);
  });
});

describe("lines", () => {
  it("add up to four and leave one behind", () => {
    let lines = cardPresetLines("compact", "project");
    lines = addLine(addLine(addLine(addLine(lines))));
    expect(lines).toHaveLength(4);
    expect(removeCardLine(lines, 0)[0]).toEqual({ left: [], right: [] });
    expect(removeCardLine([{ left: ["task"], right: [] }], 0)).toEqual([{ left: ["task"], right: [] }]);
  });
});

describe("a narrow card's lines", () => {
  const details = (lines: ReturnType<typeof narrowLines>) => lines.flatMap((l) => [...l.left, ...l.right]).sort();

  it("give the task its own, its pull request at the end", () => {
    expect(narrowLines(cardPresetLines("compact", "project"), "project")).toEqual([
      { left: ["task"], right: ["pr", "checks"] },
      { left: ["branch", "changes"], right: [] },
    ]);
    expect(narrowLines([{ left: ["task"], right: ["pr"] }], "project")).toEqual([{ left: ["task"], right: ["pr"] }]);
  });

  it("lose nothing of a layout of your own", () => {
    const own = [
      { left: ["branch" as const], right: ["ports" as const] },
      { left: ["changes" as const, "project" as const], right: ["review" as const, "pr" as const] },
    ];
    expect(narrowLines(own, "task")).toEqual([
      own[0],
      { left: ["project"], right: ["pr"] },
      { left: ["changes"], right: ["review"] },
    ]);
    const all = cardPresetLines("all", "project");
    expect(details(narrowLines(all, "project"))).toEqual(details(all));
  });
});
