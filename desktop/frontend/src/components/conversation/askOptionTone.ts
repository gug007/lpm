// How a question's answers look, in its chat and on its sidebar card.

export const KEY_CAP =
  "inline-flex shrink-0 items-center justify-center rounded-[5px] font-mono font-semibold leading-none";
export const CAP_ON = "bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)]";
export const CAP_OFF = "bg-[color-mix(in_srgb,var(--text-primary)_9%,transparent)] text-[var(--text-secondary)]";
// The answer ↵ would pick in the terminal carries the card's amber, whole on a
// button and as a ring on a row; the rest stay plain.
const INK = "text-[#1f1600]";
export const SOLID = `bg-[var(--accent-amber-fill)] ${INK}`;
export const CAP_SOLID = `bg-black/15 ${INK}`;
export const HOVER_SOLID = "enabled:hover:bg-[color-mix(in_srgb,var(--accent-amber-fill)_85%,white)]";
export const ON =
  "bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-amber)_55%,transparent)]";
export const OFF =
  "bg-[color-mix(in_srgb,var(--text-primary)_2.5%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--text-primary)_12%,transparent)]";
// In a pick-many question the amber is for the ticked answers, so the one the keys
// are on has a stronger ring, ticked or not.
export const ON_AIMED =
  "bg-[color-mix(in_srgb,var(--text-primary)_6%,transparent)] shadow-[inset_0_0_0_1.5px_var(--accent-amber)]";
export const OFF_AIMED =
  "bg-[color-mix(in_srgb,var(--text-primary)_2.5%,transparent)] shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--text-primary)_45%,transparent)]";
export const HOVER = "enabled:hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]";

interface AskOptionSize {
  cap: string;
  row: string;
  /** A row with nothing under its label, when that's another size. */
  line?: string;
  label: string;
  meaning: string;
  button: string;
  icon: number;
}

export const CHAT_SIZE: AskOptionSize = {
  cap: "size-5 text-[11px]",
  row: "min-h-11 gap-2.5 rounded-[10px] px-3 py-2.5",
  line: "min-h-[38px] gap-2.5 rounded-[10px] px-3 py-2",
  label: "text-[13.5px]",
  meaning: "text-[12.5px]",
  button: "min-h-9 gap-2 rounded-[9px] px-2.5 py-1 text-[13px]",
  icon: 14,
};

/** For a narrow card: its plain answers fill the row they share. */
export const COMPACT_SIZE: AskOptionSize = {
  cap: "size-[17px] text-[10px]",
  row: "gap-2 rounded-[9px] p-[7px]",
  label: "text-[12px]",
  meaning: "line-clamp-2 text-[11px]",
  button: "min-h-7 flex-auto gap-[7px] rounded-lg py-1 pl-1.5 pr-2 text-[12px] leading-4",
  icon: 12,
};
