// The primary button's colors, for a control that sizes itself.
export const BTN_PRIMARY_TONE =
  "bg-[var(--text-primary)] text-[var(--bg-primary)] transition-opacity hover:opacity-85";
export const BTN_PRIMARY = `rounded-md ${BTN_PRIMARY_TONE} px-3 py-1.5 text-xs font-medium disabled:cursor-default disabled:opacity-40`;
// A row's one thing to do: Sign in.
export const BTN_SIGN_IN = `rounded-md ${BTN_PRIMARY_TONE} px-3 py-1.5 text-[11px] font-medium`;
export const BTN_SECONDARY =
  "rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] disabled:opacity-50";
// A borderless secondary button for a dialog's footer: Cancel or Not now.
export const BTN_QUIET =
  "rounded-lg px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)]";
export const BTN_SECONDARY_SM =
  "rounded-md border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] disabled:opacity-50";
// On a note's tinted box: Update branch, Commit them.
export const BTN_ON_NOTE =
  "inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-muted)] disabled:opacity-50";

export const TEXT_ACTION =
  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

export const ICON_ACTION =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40";

export const ICON_ACTION_DANGER = `${ICON_ACTION} hover:text-[var(--accent-red)]!`;
