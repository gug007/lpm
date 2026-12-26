import type { PointerEvent } from "react";

const ROW_SHARED_CLASS =
  "flex w-full select-none gap-3 rounded-md px-3 text-left text-sm outline-none transition-colors";
export const ROW_BASE_CLASS = `${ROW_SHARED_CLASS} items-center py-2`;
// `py-1` around a 20px name and a 13px line: 42px, the rhythm SidebarHeaderShell
// gives a folder with something to report.
export const ROW_TWO_LINE_CLASS = `${ROW_SHARED_CLASS} items-start py-1`;
// One disclosure step: `px-3` (12px) plus 15px, applied to the rows inside an
// expanded folder. Overrides ROW_BASE_CLASS's `px-3` the same way `pr-*` does.
// The folder tree's elbows land on the status dot this leaves room for.
export const ROW_INDENT_CLASS = "pl-[27px]";
// A line of its own under a project: one of its videos, or what its older agents
// or videos fold into.
export const SIDEBAR_SUBROW_CLASS =
  "flex w-full select-none items-center gap-2 rounded-md py-1 pr-3 text-left text-[var(--text-muted)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-cyan)]/60";
// A copy's name at rest, on a row button marked `group/row`.
export const COPY_NAME_CLASS =
  "text-[var(--text-muted)] group-hover/row:text-[var(--text-primary)] group-data-[linked]/row:text-[var(--text-primary)]";

// Room at a project row's end for what parks there: the ⋮ once the row is
// hovered or holding the menu, the agent chevron, and the mark of a synced copy.
// `action` is where the origin button lines up, just inside that room. Spelled
// out per case — Tailwind only emits the classes it can read here.
const ROW_TRAILING = {
  none: { rest: "group-hover:pr-9", menu: "pr-9", action: "right-9" },
  chevron: { rest: "pr-8 group-hover:pr-14", menu: "pr-14", action: "right-14" },
  mark: { rest: "pr-7 group-hover:pr-14", menu: "pr-14", action: "right-14" },
  both: { rest: "pr-14 group-hover:pr-20", menu: "pr-20", action: "right-20" },
} as const;

// The same, 48px wider on hover for the reading's Pause and Stop in front of
// the rest, on a row that a reading aloud is folded away under.
const ROW_TRAILING_READING = {
  none: { rest: "group-hover:pr-[84px]", menu: "pr-[84px]", action: "right-[84px]" },
  chevron: { rest: "pr-8 group-hover:pr-[104px]", menu: "pr-[104px]", action: "right-[104px]" },
  mark: { rest: "pr-7 group-hover:pr-[104px]", menu: "pr-[104px]", action: "right-[104px]" },
  both: { rest: "pr-14 group-hover:pr-32", menu: "pr-32", action: "right-32" },
} as const;

// What a project row shows only while it's hovered, or while one of these
// controls has focus.
export const ON_ROW_HOVER_CLASS =
  "pointer-events-none opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100";

// A sidebar row's own buttons, the size of the row's end.
export const END_BUTTON_CLASS =
  "flex h-5 w-5 items-center justify-center rounded-md text-[var(--text-secondary)] outline-none hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60 aria-disabled:cursor-default aria-disabled:opacity-40 aria-disabled:hover:bg-transparent aria-disabled:hover:text-[var(--text-secondary)]";

// Keeps a press on a button inside a row from starting the row's drag.
export const stopPointer = (e: PointerEvent) => e.stopPropagation();

export function rowTrailing(chevron: boolean, mark: boolean, reading = false) {
  const room = reading ? ROW_TRAILING_READING : ROW_TRAILING;
  return room[chevron ? (mark ? "both" : "chevron") : mark ? "mark" : "none"];
}
