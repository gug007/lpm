import { describe, expect, it } from "vitest";
import type { PreviousUsage, UsageBreakdown } from "../../types";
import { bucketDays } from "./chartBuckets";
import { projectPanelRows, sortProjectRows } from "./projectsPanelRows";
import { day, tokens } from "./statsFixtures";
import { REMOVED_PROJECTS } from "./statsGroups";

const days = [
  day("2026-10-13", [
    { project: "web", total: 300 },
    { project: "api", total: 100, provider: "codex" },
  ]),
  day("2026-10-14", [{ project: "web", total: 100 }]),
];

const breakdown = (key: string, total: number): UsageBreakdown => ({
  key,
  label: key,
  sessions: 1,
  tokens: tokens(total),
});

const previous: PreviousUsage = {
  sessions: 1,
  totals: tokens(200),
  projects: [breakdown("web", 200)],
};

describe("projectPanelRows", () => {
  const rows = projectPanelRows(days, [], bucketDays(days, "day"), previous);
  const web = rows.find((row) => row.key === "web")!;
  const api = rows.find((row) => row.key === "api")!;

  it("shares the total between projects rather than scaling to the biggest", () => {
    expect(web.share).toBeCloseTo(0.8);
    expect(api.share).toBeCloseTo(0.2);
  });

  it("prices each project and compares it with the period before", () => {
    expect(web.cost).toBeGreaterThan(0);
    expect(web.change).toBeCloseTo(1);
    expect(api.change).toBe("new");
    expect(web.spark).toEqual([300, 100]);
  });

  it("falls back to the period's rows, without cost, when no per-project days came", () => {
    const fallback = projectPanelRows(
      days.map(({ projects: _, ...rest }) => rest),
      [breakdown("web", 400)],
      [],
    );
    expect(fallback).toEqual([
      { key: "web", tokens: 400, sessions: 1, cost: null, share: 1, change: null, spark: [], copies: [] },
    ]);
  });

  it("sorts brand-new projects above every change", () => {
    const sorted = sortProjectRows(rows, "change", true, (key) => key);
    expect(sorted.map((row) => row.key)).toEqual(["api", "web"]);
  });
});

describe("copies and removed projects", () => {
  const worked = [
    day("2026-10-13", [
      { project: "web", total: 300 },
      { project: "web-billing", total: 200 },
      { project: "web-search", total: 100, provider: "codex" },
      { project: "api", total: 200 },
      { project: `${REMOVED_PROJECTS}/web-old`, total: 150 },
      { project: `${REMOVED_PROJECTS}/tool`, total: 50 },
    ]),
  ];
  const before: PreviousUsage = {
    sessions: 1,
    totals: tokens(400),
    projects: [
      breakdown("web", 200),
      breakdown("web-2", 100),
      breakdown(`${REMOVED_PROJECTS}/tool`, 100),
    ],
  };
  const copies = { "web-billing": "web", "web-search": "web", "web-2": "web" };
  const rows = projectPanelRows(worked, [], bucketDays(worked, "day"), before, copies);
  const web = rows.find((row) => row.key === "web")!;
  const gone = rows.find((row) => row.key === REMOVED_PROJECTS)!;

  it("adds a project's copies to its row, those that worked only before included", () => {
    expect(rows.map((row) => row.key).sort()).toEqual([REMOVED_PROJECTS, "api", "web"]);
    expect(web).toMatchObject({ tokens: 600, sessions: 3, share: 0.6, change: 1, spark: [600] });
    expect(web.cost).toBeCloseTo(
      projectPanelRows(worked, [], [])
        .filter((row) => row.key.startsWith("web"))
        .reduce((sum, row) => sum + (row.cost ?? 0), 0),
      8,
    );
  });

  it("keeps each copy that worked, to unfold", () => {
    expect(web.copies.map((row) => [row.key, row.tokens, row.change])).toEqual([
      ["web-billing", 200, "new"],
      ["web-search", 100, "new"],
    ]);
    expect(rows.find((row) => row.key === "api")!.copies).toEqual([]);
  });

  it("puts every removed project in one row", () => {
    expect(gone).toMatchObject({ tokens: 200, share: 0.2, change: 1 });
    expect(gone.copies).toHaveLength(2);
  });

  it("gives a project whose copies did all the work its row too", () => {
    const only = projectPanelRows([day("d", [{ project: "web-billing", total: 9 }])], [], [], undefined, copies);
    expect(only.map((row) => [row.key, row.copies.length])).toEqual([["web", 1]]);
  });
});
