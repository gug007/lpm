// The sidebar footer's navigation items. Each one lives either in the sidebar
// itself or inside the More menu, and the user moves it between the two.

// Canonical order, used by both places: the sidebar renders the items it holds
// top to bottom, the menu renders the rest. Moving an item out and back leaves
// the footer exactly as it was.
export const NAV_ITEM_IDS = [
  "todos",
  "terminals",
  "lessons",
  "gallery",
  "awake",
  "automations",
  "archive",
  "disk",
  "usage",
  "stats",
  "ports",
  "recap",
  "mobile",
  "github",
] as const;

export type NavItemId = (typeof NAV_ITEM_IDS)[number];

// The items the menu folds into its Tools submenu, after its other rows: places
// visited now and then, and the app itself, which as rows of their own would
// make the menu a long list.
export const NAV_TOOLS_IDS: readonly NavItemId[] = ["usage", "stats", "ports", "recap", "github"];

// The tools kept below the panel's divider: the app itself rather than a view
// of your work.
export const NAV_UTILITY_IDS: readonly NavItemId[] = ["github"];

// The lesson playlist the feedback lessons rail opens in the browser.
export const TUTORIAL_PLAYLIST_URL = "https://www.youtube.com/playlist?list=PLGgzBw1aFVk8";

// To-dos and Terminals start out in the open: work written down for later and
// a shell for anything not tied to a project are reached often enough that a
// menu hop is a tax.
export const DEFAULT_SIDEBAR_NAV: readonly NavItemId[] = ["todos", "terminals"];

export function isNavItemId(value: unknown): value is NavItemId {
  return (
    typeof value === "string" && (NAV_ITEM_IDS as readonly string[]).includes(value)
  );
}

/** Sanitize a stored list: known ids only, deduped, in canonical order.
 *  `undefined` for anything that isn't a list, which is what keeps "the user
 *  emptied the sidebar" distinguishable from "the user never touched it". */
export function normalizeSidebarNav(raw: unknown): NavItemId[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return NAV_ITEM_IDS.filter((id) => raw.includes(id));
}

/** The list with `id` moved into the sidebar (`inSidebar`) or into the menu. */
export function withSidebarNav(
  current: readonly NavItemId[],
  id: NavItemId,
  inSidebar: boolean,
): NavItemId[] {
  return NAV_ITEM_IDS.filter((item) =>
    item === id ? inSidebar : current.includes(item),
  );
}

/** The items the menu is left holding, in canonical order. */
export function menuNavItems(inSidebar: readonly NavItemId[]): NavItemId[] {
  return NAV_ITEM_IDS.filter((id) => !inSidebar.includes(id));
}

export function isDefaultSidebarNav(current: readonly NavItemId[]): boolean {
  return (
    current.length === DEFAULT_SIDEBAR_NAV.length &&
    DEFAULT_SIDEBAR_NAV.every((id, i) => current[i] === id)
  );
}

/** What a row folded into More has for the user, as the button's dot shows it. */
export type MenuSignal = "needs-you" | "new" | "running";

const BY_URGENCY: MenuSignal[] = ["needs-you", "new", "running"];

/** The one signal the More button shows for every row folded inside it. */
export function strongestSignal(signals: (MenuSignal | undefined)[]): MenuSignal | undefined {
  return BY_URGENCY.find((signal) => signals.includes(signal));
}
