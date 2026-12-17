// A question card with more in it than fits scrolls under its answers.

/** The answers: they stay in view at the card's foot, and what scrolls under
 *  them fades out. */
export const PINNED =
  "sticky -bottom-[13px] z-10 -mx-[13px] -mb-2.5 rounded-b-[13px] bg-[color-mix(in_srgb,var(--text-primary)_4%,var(--terminal-bg))] px-[13px] pb-2.5 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-2.5 before:bg-gradient-to-t before:from-[color-mix(in_srgb,var(--text-primary)_4%,var(--terminal-bg))] before:to-transparent";

/** The last thing in a card without pinned answers: its foot fades while more is
 *  below, and at the end only its padding does. */
export const MORE_BELOW =
  "pointer-events-none sticky -bottom-[13px] z-10 -mx-[13px] -mb-[13px] -mt-5 h-[23px] shrink-0 rounded-b-[13px] bg-gradient-to-t from-[color-mix(in_srgb,var(--text-primary)_4%,var(--terminal-bg))] to-transparent";
