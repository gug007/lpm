// The number beside a usage bar: red once its limit is reached, faint when the
// reading is old.
export function usagePercentColor({ reached, stale }: { reached: boolean; stale: boolean }): string {
  if (reached) return "font-medium text-[var(--accent-red-text)]";
  return stale ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]";
}
