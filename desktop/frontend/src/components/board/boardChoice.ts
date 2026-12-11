import { BTN_PRIMARY_TONE } from "../ui/buttons";

const CHOICE =
  "flex min-w-0 max-w-full items-center gap-1 rounded-md border px-2 py-0.5 text-left text-[11px] disabled:opacity-50";

/** A card's answers and ways on: the one most likely wanted filled in, the rest plain. */
export const choiceClass = (primary: boolean) =>
  `${CHOICE} ${
    primary
      ? `border-transparent ${BTN_PRIMARY_TONE}`
      : "border-[var(--border)] bg-[var(--bg-primary)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
  }`;
