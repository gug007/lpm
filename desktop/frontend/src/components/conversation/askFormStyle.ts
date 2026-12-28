// How the buttons of an MCP server's form look in the chat's question card.
import { CAP_ON } from "./askOptionTone";

export const BUTTON = "h-7 rounded-md px-2.5 text-xs font-medium transition-colors";
export const MAIN = `${BUTTON} bg-[color-mix(in_srgb,var(--accent-amber)_20%,transparent)] text-[var(--accent-amber-text)] hover:bg-[color-mix(in_srgb,var(--accent-amber)_30%,transparent)]`;
export const OTHER = `${BUTTON} bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] text-[var(--text-primary)] hover:bg-[color-mix(in_srgb,var(--text-primary)_12%,transparent)]`;
export const QUIET = `${BUTTON} text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`;
export const PICKED = CAP_ON;
export const MORE = "self-start text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]";
