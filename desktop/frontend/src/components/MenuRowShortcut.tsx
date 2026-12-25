export function MenuRowShortcut({ keys }: { keys: string }) {
  return <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{keys}</span>;
}
