interface ServiceErrorCountProps {
  errors: number;
  className?: string;
}

// How many errors a service has logged, as the red pill its tab and its row in
// the list of hidden tabs both show.
export function ServiceErrorCount({ errors, className = "" }: ServiceErrorCountProps) {
  return (
    <span
      className={`flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-red)]/15 px-1 font-sans text-[10px] font-semibold tabular-nums text-[var(--accent-red-text)] ${className}`}
    >
      {errors > 99 ? "99+" : errors}
    </span>
  );
}
