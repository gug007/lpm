import type { SignInTrack } from "../signInSteps";

// Where a sign-in is on its way: the steps done in green, the one it's on in
// bold, and what's left.
export function SignInStageTrack({ track }: { track: SignInTrack }) {
  return (
    <ol aria-label="Sign-in progress" className="flex items-center gap-1.5">
      {track.labels.map((label, i) => {
        const done = i < track.at;
        const now = i === track.at;
        const last = i === track.labels.length - 1;
        return (
          <li
            key={label}
            aria-current={now ? "step" : undefined}
            className={`flex min-w-0 items-center gap-1.5 ${last ? "shrink-0" : "flex-1"}`}
          >
            <span
              aria-hidden
              className={`h-2 w-2 shrink-0 rounded-full ${
                done
                  ? "bg-[var(--accent-green)]"
                  : now
                    ? "bg-[var(--text-primary)]"
                    : "bg-[var(--text-muted)]/40"
              }`}
            />
            <span
              className={`whitespace-nowrap text-[11px] ${
                now
                  ? "font-semibold text-[var(--text-primary)]"
                  : done
                    ? "font-medium text-[var(--text-secondary)]"
                    : "font-medium text-[var(--text-muted)]"
              }`}
            >
              {label}
              {done && <span className="sr-only">, done</span>}
            </span>
            {!last && (
              <span
                aria-hidden
                className={`h-px min-w-2 flex-1 ${
                  done ? "bg-[var(--accent-green)]/50" : "bg-[var(--border)]"
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
