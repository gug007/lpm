// Which details a board card shows under its title, and where: as a project's
// sidebar row does (sidebarRowLayout.ts), up to four lines, each with a left
// and a right side. The title, the agent's state and the eye always lead.
import { copyLines, readLines, type LayoutLine } from "./layoutLines";
import { ROW_DETAIL_GROUPS } from "./sidebarRowDetails";
import { ROW_DETAILS, type RowDetail, type RowLine, type SidebarRowLayout } from "./sidebarRowLayout";

export const CARD_ONLY_DETAILS = ["task", "project", "agent"] as const;
export type CardOnlyDetail = (typeof CARD_ONLY_DETAILS)[number];
// A card is one agent, so what counts or names the project's agents has no
// place on it.
const PROJECT_ONLY_DETAILS = ["alert", "agents"] as const satisfies readonly RowDetail[];
type CardRowDetail = Exclude<RowDetail, (typeof PROJECT_ONLY_DETAILS)[number]>;
export type CardDetail = CardOnlyDetail | CardRowDetail;

const isCardRowDetail = (d: RowDetail): d is CardRowDetail => !(PROJECT_ONLY_DETAILS as readonly RowDetail[]).includes(d);

const CARD_DETAILS: readonly CardDetail[] = [...CARD_ONLY_DETAILS, ...ROW_DETAILS.filter(isCardRowDetail)];

export const CARD_ONLY_INFO: Record<CardOnlyDetail, { label: string; hint: string }> = {
  task: { label: "Task", hint: "The agent's tab title" },
  project: { label: "Project", hint: "The project or copy the agent works in" },
  agent: { label: "Agent", hint: "Which agent it is: Claude Code, Codex…" },
};

export type CardLine = LayoutLine<CardDetail>;

// What a card is named by: the copy it runs in, or its tab's title.
export type CardTitle = "project" | "task";

export interface BoardCardLayout {
  // Draws the sidebar's project rows instead of lines of its own.
  followSidebar: boolean;
  lines: CardLine[];
  title: CardTitle;
  hideDefaultBranch: boolean;
  prStateWord: boolean;
  checksOnlyFailing: boolean;
  linkNames: boolean;
}

export type CardPresetId = "sidebar" | "compact" | "two" | "all";

// Written for a card named by its project, with the task under it.
const CARD_PRESETS: Record<Exclude<CardPresetId, "sidebar">, CardLine[]> = {
  compact: [{ left: ["task", "branch", "changes"], right: ["pr", "checks"] }],
  two: [
    { left: ["task"], right: ["pr", "checks", "review", "origin"] },
    { left: ["branch", "changes"], right: ["commit"] },
  ],
  all: [
    { left: ["task", "agent"], right: ["pr", "checks", "review", "origin"] },
    { left: ["branch", "changes", "files"], right: ["ahead", "commit"] },
    { left: ["status", "todos", "links"], right: ["ports", "version"] },
  ],
};

export const CARD_PRESET_LABELS: Record<CardPresetId, string> = {
  sidebar: "Same as sidebar",
  compact: "Compact",
  two: "Two lines",
  all: "Everything",
};

export const CARD_DETAIL_GROUPS: { label: string; details: CardDetail[] }[] = [
  { label: "Card", details: [...CARD_ONLY_DETAILS] },
  ...ROW_DETAIL_GROUPS.map((g) => ({ ...g, details: g.details.filter(isCardRowDetail) })),
];

/** The name that isn't the title: the task under a project's name, the
 *  project under a task. */
const subtitleOf = (title: CardTitle): CardOnlyDetail => (title === "project" ? "task" : "project");

/** The details a card titled so can place: all but its title's own name. */
export const cardDetailsFor = (title: CardTitle): CardDetail[] => CARD_DETAILS.filter((d) => d !== title);

/** Lines for a card that changes its title: the new title's name, wherever it
 *  sat, becomes the old one's, so neither shows twice. */
export function retitled(lines: readonly CardLine[], title: CardTitle): CardLine[] {
  const other = subtitleOf(title);
  const placed = lines.some((l) => l.left.includes(other) || l.right.includes(other));
  const swap = (side: CardDetail[]) => side.flatMap((d) => (d !== title ? [d] : placed ? [] : [other]));
  return lines.map((l) => ({ left: swap(l.left), right: swap(l.right) }));
}

export function cardPresetLines(id: Exclude<CardPresetId, "sidebar">, title: CardTitle): CardLine[] {
  return retitled(copyLines(CARD_PRESETS[id]), title);
}

export const DEFAULT_CARD_LAYOUT: BoardCardLayout = {
  followSidebar: false,
  lines: copyLines(CARD_PRESETS.compact),
  title: "project",
  hideDefaultBranch: true,
  prStateWord: false,
  checksOnlyFailing: false,
  linkNames: false,
};

const isCardDetail = (v: unknown): v is CardDetail =>
  typeof v === "string" && (CARD_DETAILS as readonly string[]).includes(v);

const flag = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

// A detail sits in one place only, so the first time it appears wins, and the
// title's own name never sits on a line.
export function normalizeCardLayout(raw: unknown): BoardCardLayout {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CARD_LAYOUT, lines: copyLines(DEFAULT_CARD_LAYOUT.lines) };
  const r = raw as Partial<Record<keyof BoardCardLayout, unknown>>;
  const title: CardTitle = r.title === "task" ? "task" : "project";
  return {
    followSidebar: r.followSidebar === true,
    lines: readLines(r.lines, isCardDetail, new Set([title])) ?? cardPresetLines("compact", title),
    title,
    hideDefaultBranch: flag(r.hideDefaultBranch, DEFAULT_CARD_LAYOUT.hideDefaultBranch),
    prStateWord: flag(r.prStateWord, false),
    checksOnlyFailing: flag(r.checksOnlyFailing, false),
    linkNames: flag(r.linkNames, false),
  };
}

/** The sidebar's rows on a card: its lines as they are, less the agent alert and count,
 *  with the name that isn't the title leading line 1. */
export function linesFromSidebar(sidebar: SidebarRowLayout, title: CardTitle): CardLine[] {
  const keep = (side: RowDetail[]) => side.filter(isCardRowDetail);
  return sidebar.lines.map((l, i) => ({
    left: i === 0 ? [subtitleOf(title), ...keep(l.left)] : keep(l.left),
    right: keep(l.right),
  }));
}

/** A card layout that drew the sidebar's rows, made its own: the same lines
 *  and options, kept from then on. */
export function ownCardLayout(card: BoardCardLayout, sidebar: SidebarRowLayout): BoardCardLayout {
  if (!card.followSidebar) return card;
  return {
    ...card,
    followSidebar: false,
    lines: linesFromSidebar(sidebar, card.title),
    hideDefaultBranch: sidebar.hideDefaultBranch,
    prStateWord: sidebar.prStateWord,
    checksOnlyFailing: sidebar.checksOnlyFailing,
    linkNames: sidebar.linkNames,
  };
}

export function cardPresetOf(card: BoardCardLayout): CardPresetId | null {
  if (card.followSidebar) return "sidebar";
  const key = JSON.stringify(card.lines);
  const ids = Object.keys(CARD_PRESETS) as Exclude<CardPresetId, "sidebar">[];
  return ids.find((id) => JSON.stringify(cardPresetLines(id, card.title)) === key) ?? null;
}

export interface CardView {
  title: CardTitle;
  lines: CardLine[];
  // The row details among them as a sidebar layout, for what reads and draws
  // them: the card's options, and changes counted as the sidebar counts them,
  // since both read the same numbers.
  row: SidebarRowLayout;
}

const isRowDetail = (d: CardDetail): d is CardRowDetail => !(CARD_ONLY_DETAILS as readonly string[]).includes(d);

/** What a card draws under its title, from its layout and the sidebar's. */
export function cardView(card: BoardCardLayout, sidebar: SidebarRowLayout): CardView {
  const own = ownCardLayout(card, sidebar);
  const lines: RowLine[] = own.lines.map((l) => ({ left: l.left.filter(isRowDetail), right: l.right.filter(isRowDetail) }));
  return {
    title: own.title,
    lines: own.lines,
    row: {
      ...sidebar,
      lines,
      hideDefaultBranch: own.hideDefaultBranch,
      prStateWord: own.prStateWord,
      checksOnlyFailing: own.checksOnlyFailing,
      linkNames: own.linkNames,
    },
  };
}

/** The card's row details the sidebar's rows don't look up, as a layout for
 *  the lookups the board runs itself while it's open. */
export function beyondSidebar(row: SidebarRowLayout, sidebar: SidebarRowLayout): SidebarRowLayout {
  const asked = new Set(sidebar.lines.flatMap((l) => [...l.left, ...l.right]));
  const left = row.lines.flatMap((l) => [...l.left, ...l.right]).filter((d) => !asked.has(d));
  return { ...row, lines: [{ left, right: [] }] };
}

// No line holds the name, so any can go, but one stays to drop details on. A
// removed line's details go back to the hidden ones.
export function removeCardLine(lines: readonly CardLine[], index: number): CardLine[] {
  if (lines.length <= 1) return copyLines(lines);
  return copyLines(lines).filter((_, i) => i !== index);
}

/** Under this width a card's name shares its line with nothing but its pull
 *  request. */
export const NARROW_CARD = 220;
const BESIDE_NAME: readonly CardDetail[] = ["pr", "checks"];

/** `lines` for a narrow card: the task or project named under its title gets a
 *  line of its own, its pull request at the end, and what else was on that line
 *  goes on the next. */
export function narrowLines(lines: readonly CardLine[], title: CardTitle): CardLine[] {
  const name = subtitleOf(title);
  return lines.flatMap(({ left, right }) => {
    if (!left.includes(name) && !right.includes(name)) return [{ left, right }];
    const rest = {
      left: left.filter((d) => d !== name),
      right: right.filter((d) => d !== name && !BESIDE_NAME.includes(d)),
    };
    const first = { left: [name], right: right.filter((d) => BESIDE_NAME.includes(d)) };
    return rest.left.length > 0 || rest.right.length > 0 ? [first, rest] : [first];
  });
}
