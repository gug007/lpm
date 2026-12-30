import type { Todo, TodoEnd } from "../../todos";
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

export const TODO_FILE_COUNTS = "shrink-0 font-mono text-[11px] font-semibold";

export const TODO_RUN = `${BTN_PRIMARY} inline-flex h-7 shrink-0 items-center gap-1.5`;

export const TODO_SMALL = `${BTN_SECONDARY_SM} inline-flex h-7 shrink-0 items-center gap-1.5`;

export const TODO_RUN_FACE = `${BTN_PRIMARY_TONE} inline-flex items-center gap-1.5 whitespace-nowrap rounded-l-md pl-2.5 pr-2 text-xs font-medium`;

export const TODO_RUN_CARET = `${BTN_PRIMARY_TONE} inline-flex w-6 items-center justify-center rounded-r-md border-l border-[var(--bg-primary)]/25`;

// How a to-do that waits for review reads by how its run ended: the words after
// the agent's name, and their colour and its box's.
const TODO_ENDED: Record<TodoEnd, { said: string; tone: string; edge: string; fill: string; card: string; rule: string }> = {
  finished: {
    said: "finished",
    tone: "text-[var(--accent-blue)]",
    edge: "border-[var(--accent-blue)] hover:bg-[var(--accent-blue)]/20",
    fill: "bg-[var(--accent-blue)]",
    card: TODO_CARD,
    rule: "border-[var(--accent-blue)]/25",
  },
  stopped: {
    said: "stopped",
    tone: "text-[var(--accent-amber-text)]",
    edge: "border-[var(--accent-amber)] hover:bg-[var(--accent-amber)]/20",
    fill: "bg-[var(--accent-amber)]",
    card: TODO_CARD_ASKS,
    rule: "border-[var(--accent-amber)]/30",
  },
  error: {
    said: "hit a problem",
    tone: "text-[var(--accent-red-text)]",
    edge: "border-[var(--accent-red)] hover:bg-[var(--accent-red)]/20",
    fill: "bg-[var(--accent-red)]",
    card: "flex flex-col rounded-lg border border-[var(--accent-red)]/40 bg-[var(--accent-red)]/10 p-3",
    rule: "border-[var(--accent-red)]/25",
  },
};

export const todoEnded = (todo: Todo) => TODO_ENDED[todo.ended] ?? TODO_ENDED.finished;
