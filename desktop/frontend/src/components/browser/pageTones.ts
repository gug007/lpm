// The page area mirrors the chosen BROWSER theme (not the app theme), so a light
// browser shows a light surface there instead of the dark app background.
export interface PageTones {
  surface: string;
  badge: string;
  title: string;
  sub: string;
  button: string;
  log: string;
  logError: string;
  logWarning: string;
}

export const DARK_PAGE: PageTones = {
  surface: "bg-[#1c1c1e]",
  badge: "border-white/10 bg-white/[0.06] text-white/55",
  title: "text-white/85",
  sub: "text-white/45",
  button: "border-white/10 text-white/85 hover:bg-white/[0.08]",
  log: "border-white/10 bg-black/20 text-white/55",
  logError: "text-[#f87171]",
  logWarning: "text-[#fbbf24]",
};

export const LIGHT_PAGE: PageTones = {
  surface: "bg-white",
  badge: "border-black/10 bg-black/[0.04] text-black/45",
  title: "text-black/80",
  sub: "text-black/45",
  button: "border-black/10 text-black/80 hover:bg-black/[0.05]",
  log: "border-black/10 bg-black/[0.03] text-black/60",
  logError: "text-[#b91c1c]",
  logWarning: "text-[#b45309]",
};

// Where pages open in another browser, the area is the app's own.
export const APP_PAGE: PageTones = {
  surface: "bg-[var(--bg-primary)]",
  badge: "border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-muted)]",
  title: "text-[var(--text-primary)]",
  sub: "text-[var(--text-muted)]",
  button: "border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
  log: "border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]",
  logError: "text-[var(--accent-red-text)]",
  logWarning: "text-[var(--accent-amber-text)]",
};
