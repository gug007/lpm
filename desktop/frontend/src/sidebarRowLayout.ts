// Which details a project's sidebar row shows and where: up to four lines,
// each with a left side (after the name on line 1) and a right side. Line 1
// always holds the dot and the name; a lower line shows only for a project it
// has something to say about.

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
] as const;

export type RowDetail = (typeof ROW_DETAILS)[number];
export type RowSide = "left" | "right";

export interface RowLine {
  left: RowDetail[];
  right: RowDetail[];
}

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

export const MAX_ROW_LINES = 4;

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

const copyLines = (lines: readonly RowLine[]): RowLine[] =>
  lines.map((l) => ({ left: [...l.left], right: [...l.right] }));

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
  const seen = new Set<RowDetail>();
  const side = (v: unknown): RowDetail[] => {
    if (!Array.isArray(v)) return [];
    const out: RowDetail[] = [];
    for (const d of v) {
      if (!isDetail(d) || seen.has(d)) continue;
      seen.add(d);
      out.push(d);
    }
    return out;
  };
  const rawLines = Array.isArray(r.lines) ? r.lines.slice(0, MAX_ROW_LINES) : null;
  const lines = rawLines
    ? rawLines.map((l) => {
        const line = (l && typeof l === "object" ? l : {}) as Partial<Record<RowSide, unknown>>;
        return { left: side(line.left), right: side(line.right) };
      })
    : copyLines(DEFAULT_ROW_LAYOUT.lines);
  if (lines.length === 0) lines.push({ left: [], right: [] });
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

export function placedDetails(lines: readonly RowLine[]): Set<RowDetail> {
  return new Set(lines.flatMap((l) => [...l.left, ...l.right]));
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

export function addLine(lines: readonly RowLine[]): RowLine[] {
  if (lines.length >= MAX_ROW_LINES) return copyLines(lines);
  return [...copyLines(lines), { left: [], right: [] }];
}

// Line 1 holds the name, so it stays; a removed line's details go back to the
// hidden ones.
export function removeLine(lines: readonly RowLine[], index: number): RowLine[] {
  if (index <= 0) return copyLines(lines);
  return copyLines(lines).filter((_, i) => i !== index);
}

// What one project's row draws: line 1 always, a lower line only while one of
// its details has something to say, and each side only the details that do.
export function visibleLines(lines: readonly RowLine[], has: (detail: RowDetail) => boolean): RowLine[] {
  const out: RowLine[] = [];
  lines.forEach((line, i) => {
    const left = line.left.filter(has);
    const right = line.right.filter(has);
    if (i === 0 || left.length > 0 || right.length > 0) out.push({ left, right });
  });
  return out;
}
