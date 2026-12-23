// Which details a project's sidebar row shows and where: up to four lines,
// each with a left side (after the name on line 1) and a right side. Line 1
// always holds the dot and the name; a lower line shows only for a project it
// has something to say about.
import { copyLines, placedDetails, readLines, type LayoutLine } from "./layoutLines";

export const ROW_DETAILS = [
  "status",
  "alert",
  "links",
  "pr",
  "checks",
  "review",
  "origin",
  "ahead",
  "branch",
  "changes",
  "files",
  "commit",
  "ports",
  "version",
  "todos",
  "agents",
] as const;

export type RowDetail = (typeof ROW_DETAILS)[number];
export type RowSide = "left" | "right";

export type RowLine = LayoutLine<RowDetail>;

export type ChangesSince = "commit" | "branch";

export interface SidebarRowLayout {
  lines: RowLine[];
  hideDefaultBranch: boolean;
  changesSince: ChangesSince;
  prStateWord: boolean;
  checksOnlyFailing: boolean;
  // Each About link beside its icon: "AND-1423", "Slack thread".
  linkNames: boolean;
  // Which details a saved layout already knew of (ROW_LAYOUT_VERSION).
  version: number;
}

// Raised when a new detail joins layouts saved before it: 2 added Review.
const ROW_LAYOUT_VERSION = 2;


export type RowPresetId = "today" | "two" | "three" | "all";

const ROW_PRESETS: Record<RowPresetId, RowLine[]> = {
  today: [
    { left: ["alert", "links"], right: ["origin"] },
    { left: ["status"], right: [] },
  ],
  two: [
    { left: ["alert", "links"], right: ["pr", "checks", "review", "origin"] },
    { left: ["status", "branch", "changes"], right: ["commit"] },
  ],
  three: [
    { left: ["alert", "links"], right: ["pr", "checks", "review", "origin"] },
    { left: ["status", "branch"], right: ["ahead"] },
    { left: ["changes", "files"], right: ["ports", "commit"] },
  ],
  all: [
    { left: ["alert", "links"], right: ["pr", "checks", "review", "origin"] },
    { left: ["status", "branch", "changes", "files"], right: ["ahead", "commit"] },
    { left: ["ports"], right: ["version"] },
  ],
};

export const ROW_PRESET_LABELS: Record<RowPresetId, string> = {
  today: "Classic",
  two: "Two lines",
  three: "Three lines",
  all: "Everything",
};

// A layout saved as one of the presets before they held links (so before it
// had `linkNames`) reads as that preset now, so picking a preset kept meaning
// the same thing. One saved since then is left as it is.
const withoutLinks = (lines: readonly RowLine[]): string =>
  JSON.stringify(lines.map((l) => ({ left: l.left.filter((d) => d !== "links"), right: l.right })));

function upgradedPreset(lines: RowLine[]): RowLine[] {
  const key = JSON.stringify(lines);
  const id = (Object.keys(ROW_PRESETS) as RowPresetId[]).find((p) => withoutLinks(ROW_PRESETS[p]) === key);
  return id ? copyLines(ROW_PRESETS[id]) : lines;
}

// A layout saved before the Review detail gets it once, right after Checks.
function withReview(lines: RowLine[]): RowLine[] {
  if (placedDetails(lines).has("review")) return lines;
  const after = (side: RowDetail[]): RowDetail[] => {
    const i = side.indexOf("checks");
    return i < 0 ? side : [...side.slice(0, i + 1), "review", ...side.slice(i + 1)];
  };
  return lines.map((l) => ({ left: after(l.left), right: after(l.right) }));
}

export const DEFAULT_ROW_LAYOUT: SidebarRowLayout = {
  lines: copyLines(ROW_PRESETS.today),
  hideDefaultBranch: false,
  changesSince: "commit",
  prStateWord: false,
  checksOnlyFailing: false,
  linkNames: false,
  version: ROW_LAYOUT_VERSION,
};

const isDetail = (v: unknown): v is RowDetail => typeof v === "string" && (ROW_DETAILS as readonly string[]).includes(v);

// A detail sits in one place only, so the first time it appears wins.
export function normalizeRowLayout(raw: unknown): SidebarRowLayout {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ROW_LAYOUT, lines: copyLines(DEFAULT_ROW_LAYOUT.lines) };
  const r = raw as Partial<Record<keyof SidebarRowLayout, unknown>>;
  const lines = readLines(r.lines, isDetail) ?? copyLines(DEFAULT_ROW_LAYOUT.lines);
  const known = typeof r.version === "number" ? r.version : 1;
  const placed = known < 2 ? withReview(lines) : lines;
  return {
    lines: "linkNames" in r ? placed : upgradedPreset(placed),
    hideDefaultBranch: r.hideDefaultBranch === true,
    changesSince: r.changesSince === "branch" ? "branch" : "commit",
    prStateWord: r.prStateWord === true,
    checksOnlyFailing: r.checksOnlyFailing === true,
    linkNames: r.linkNames === true,
    version: ROW_LAYOUT_VERSION,
  };
}

export function presetOf(lines: readonly RowLine[]): RowPresetId | null {
  const key = JSON.stringify(lines);
  return (Object.keys(ROW_PRESETS) as RowPresetId[]).find((id) => JSON.stringify(ROW_PRESETS[id]) === key) ?? null;
}

export function presetLines(id: RowPresetId): RowLine[] {
  return copyLines(ROW_PRESETS[id]);
}

export function layoutShows(layout: SidebarRowLayout, ...details: RowDetail[]): boolean {
  const placed = placedDetails(layout.lines);
  return details.some((d) => placed.has(d));
}

// The details read from the branch's pull request lookup.
export const CI_DETAILS = ["pr", "checks", "review"] as const satisfies readonly RowDetail[];

// Pull requests and checks are matched to the branch the checkout is on, so
// they need the checkout's stats too.
export function rowStatsWanted(layout: SidebarRowLayout): boolean {
  return layoutShows(layout, "branch", "changes", "files", "commit", "version", ...CI_DETAILS);
}

/** Which stores a layout's details read. */
export interface RowDataWants {
  stats: boolean;
  ci: boolean;
  ports: boolean;
  origin: boolean;
  todos: boolean;
  links: boolean;
  agents: boolean;
}

export function rowDataWants(layout: SidebarRowLayout): RowDataWants {
  return {
    stats: rowStatsWanted(layout),
    ci: layoutShows(layout, ...CI_DETAILS),
    ports: layoutShows(layout, "ports"),
    origin: layoutShows(layout, "origin", "ahead", "branch", ...CI_DETAILS),
    todos: layoutShows(layout, "todos"),
    links: layoutShows(layout, "links"),
    agents: layoutShows(layout, "agents"),
  };
}

/** The layout with every detail on it, for a builder whose tray shows what
 *  each one would say before it's placed. */
export const everyDetail = (layout: SidebarRowLayout): SidebarRowLayout => ({
  ...layout,
  lines: [{ left: [...ROW_DETAILS], right: [] }],
});

// Line 1 holds the name, so it stays; a removed line's details go back to the
// hidden ones.
export function removeLine(lines: readonly RowLine[], index: number): RowLine[] {
  if (index <= 0) return copyLines(lines);
  return copyLines(lines).filter((_, i) => i !== index);
}
