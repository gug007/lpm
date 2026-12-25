interface CurrentRunRowProps {
  name: string;
  // The model its agent runs, when lpm knows it.
  model: string;
}

// Run #1 of Run in duplicates: the project itself, where the prompt runs in the
// terminal it was typed for.
export function CurrentRunRow({ name, model }: CurrentRunRowProps) {
  return (
    <div className="grid grid-cols-[1rem_1fr_6.5rem] items-center gap-2.5">
      <span className="text-right text-[12px] tabular-nums text-[var(--text-muted)]">1</span>
      <div className="flex h-9 min-w-0 items-center gap-2 rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg-secondary)]/40 px-3">
        <span className="min-w-0 flex-1 truncate text-[13px] text-[var(--text-secondary)]">{name}</span>
        {model && <span className="shrink-0 text-[12px] text-[var(--text-muted)]">{model}</span>}
      </div>
      <span className="text-right text-[12px] font-medium text-[var(--text-muted)]">Current</span>
    </div>
  );
}
