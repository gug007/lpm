import { hasPrimaryMod } from "../keyEvents";

export const GENERATE_CHIP =
  "rounded-full border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]";

export const isAllowKey = (e: { key: string; metaKey: boolean; ctrlKey: boolean }): boolean =>
  e.key === "Enter" && hasPrimaryMod(e);
