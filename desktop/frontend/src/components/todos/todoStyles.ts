import { agentName } from "../../agentHandoff";
import { BTN_PRIMARY, BTN_PRIMARY_TONE, BTN_SECONDARY_SM } from "../ui/buttons";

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

// The card of a to-do that has run: still working, or waiting for review.
export const TODO_CARD = "flex flex-col rounded-lg border border-[var(--accent-blue)]/40 bg-[var(--accent-blue)]/10 p-3";

// The same card while its agent waits for an answer.
export const TODO_CARD_ASKS =
  "flex flex-col rounded-lg border border-[var(--accent-amber)]/50 bg-[var(--accent-amber)]/10 p-3";

export const TODO_RUN = `${BTN_PRIMARY} inline-flex h-7 shrink-0 items-center gap-1.5`;

export const TODO_SMALL = `${BTN_SECONDARY_SM} inline-flex h-7 shrink-0 items-center gap-1.5`;

export const TODO_RUN_FACE = `${BTN_PRIMARY_TONE} inline-flex items-center gap-1.5 whitespace-nowrap rounded-l-md pl-2.5 pr-2 text-xs font-medium`;

export const TODO_RUN_CARET = `${BTN_PRIMARY_TONE} inline-flex w-6 items-center justify-center rounded-r-md border-l border-[var(--bg-primary)]/25`;

// "Claude", not "Claude Code", so a row's Run stays short.
export const shortAgent = (id: string) => agentName(id).split(" ")[0];
