// The room "back in" needs before a time of up to that many letters, on its own
// and after the window's name.
const FITS: [letters: number, alone: string, named: string][] = [
  [2, "@min-[53px]:inline", "@min-[73px]:inline"],
  [3, "@min-[60px]:inline", "@min-[80px]:inline"],
  [5, "@min-[69px]:inline", "@min-[89px]:inline"],
  [Infinity, "@min-[75px]:inline", "@min-[96px]:inline"],
];

/** "5h back in 1h 12m" on the row of a limit that is used up. It takes the
 *  room the row has left, and keeps to "5h 1h 12m" where that is too little. */
export function UsageBackIn({ window, time }: { window: string; time: string }) {
  const [, alone, named] = FITS.find(([letters]) => time.length <= letters)!;
  return (
    <span className="@container flex min-w-0 flex-1 justify-end gap-1 overflow-hidden text-[10px] tabular-nums text-[var(--text-muted)]">
      {window && <span className="shrink-0">{window}</span>}
      <span className="min-w-0 truncate">
        <span className={`hidden ${window ? `ml-1 ${named}` : alone}`}>back in </span>
        {time}
      </span>
    </span>
  );
}
