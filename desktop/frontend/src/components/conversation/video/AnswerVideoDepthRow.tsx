// One explanation in the Video card: a dot in the ring of the one picked, and
// how long its video is.
export function AnswerVideoDepthRow({
  name,
  length,
  on,
  onPick,
}: {
  name: string;
  length: string;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${name}, ${length}`}
      aria-pressed={on}
      onClick={onPick}
      className={`flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-violet)]/40 ${on ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)]"}`}
    >
      <span
        aria-hidden
        className={`h-3 w-3 shrink-0 rounded-full ${on ? "border-4 border-[var(--accent-violet)]" : "border-[1.5px] border-[var(--text-muted)]"}`}
      />
      <span className={`min-w-0 flex-1 truncate text-[12.5px] ${on ? "font-semibold" : ""}`}>{name}</span>
      <span className={`shrink-0 text-[11.5px] tabular-nums ${on ? "text-[var(--text-secondary)]" : "text-[var(--text-muted)]"}`}>{length}</span>
    </button>
  );
}
