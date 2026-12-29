/** What the mark on a usage bar means, drawn beside the limit's name: the share
 *  even use would have taken by now. A narrow card keeps the number alone. */
export function EvenPace({ percent, dim }: { percent: number; dim: boolean }) {
  return (
    <span className="@container flex min-w-0 flex-1 justify-end">
      <span
        aria-hidden="true"
        className="flex items-center gap-1.5 whitespace-nowrap text-[11px] tabular-nums text-[var(--text-muted)]"
        title="How much even use would have taken by now"
      >
        <span
          className="h-2.5 w-0.5 shrink-0 rounded-full bg-[var(--text-primary)]"
          style={{ opacity: dim ? 0.4 : 1 }}
        />
        <span>
          <span className="hidden @min-[92px]:inline">Even pace: </span>
          {percent}%
        </span>
      </span>
    </span>
  );
}
