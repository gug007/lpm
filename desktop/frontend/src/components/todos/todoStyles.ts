import { BTN_PRIMARY, BTN_SECONDARY_SM } from "../ui/buttons";

// The looks every to-do view shares, so a row reads the same on the To-dos
// page and in a project's To-dos tab.

export const TODO_TAG =
  "inline-flex h-5 max-w-[11rem] shrink-0 items-center truncate rounded px-1.5 text-[11px] text-[var(--text-secondary)] bg-[var(--bg-hover)]";

export const TODO_INBOX_TAG =
  "inline-flex h-5 shrink-0 items-center rounded border border-dashed border-[var(--border)] px-1.5 text-[11px] text-[var(--text-muted)]";

export const TODO_SECTION =
  "flex items-baseline gap-1.5 px-2.5 pb-1 pt-3 text-[12px] font-semibold text-[var(--text-secondary)]";

export const TODO_CHIP =
  "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors";

export const TODO_CHIP_ON = "bg-[var(--text-primary)] text-[var(--bg-primary)]";

export const TODO_CHIP_OFF =
  "bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

export const TODO_RUN = `${BTN_PRIMARY} inline-flex h-7 shrink-0 items-center gap-1.5`;

export const TODO_SMALL = `${BTN_SECONDARY_SM} inline-flex h-7 shrink-0 items-center gap-1.5`;
