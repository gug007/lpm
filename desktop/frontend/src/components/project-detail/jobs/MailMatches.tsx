import { mailDay, matchesText, NO_MATCH, uncheckedText } from "../../../mailMatches";
import type { MailMatchesState } from "./useMailMatches";

// Under an automation's mail search: how many emails of the last 30 days it
// finds, and the newest of them.
export function MailMatches({ matches: { found, checking, problem } }: { matches: MailMatchesState }) {
  const none = !checking && found?.count === 0;
  const unchecked = found && uncheckedText(found);
  const head = checking
    ? "Checking the last 30 days…"
    : problem
      ? `Couldn't check your recent mail: ${problem}`
      : (matchesText(found?.count ?? 0) ?? NO_MATCH);
  return (
    <div className="px-4 pb-3 pt-2 text-[12px]">
      <p
        role="status"
        className={`text-[11.5px] ${none ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}
      >
        {head}
        {!checking && unchecked && <span className="text-[var(--text-muted)]"> · {unchecked}</span>}
      </p>
      {!!found?.emails.length && (
        <ul
          aria-busy={checking}
          className={`mt-1.5 grid grid-cols-[fit-content(9rem)_minmax(0,1fr)_auto] gap-x-5 gap-y-1.5 transition-opacity ${checking ? "opacity-50" : ""}`}
        >
          {found.emails.map(({ from, subject, at }, i) => (
            <li key={`${at}-${i}`} className="contents">
              <span className="truncate text-[var(--text-secondary)]">{from || "Unknown sender"}</span>
              <span className="truncate text-[var(--text-primary)]">{subject || "No subject"}</span>
              <span className="text-right text-[11.5px] text-[var(--text-muted)]">{mailDay(at)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
