import type { MouseEvent } from "react";
import { levelStep, shortEffortLabel } from "../agentModelMenu";
import type { AIEffortOption } from "../types";

const RUNNING_DOT = "h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--accent-cyan)]";

// The level row of the composer's model menu: the levels as one low-to-high
// track that fills up to the cursor's, with Auto beside it as a chip of its own.
// Steps the cursor's model can't take stay in place, greyed, so the track keeps
// one shape as the cursor moves and shows why a level is missing.
export function ComposerLevelTrack({
  idPrefix,
  auto,
  steps,
  allowed,
  cursor,
  hover,
  running,
  onMouseDown,
  onHover,
  onChoose,
}: {
  idPrefix: string;
  auto: AIEffortOption | null;
  steps: AIEffortOption[];
  allowed: ReadonlySet<string>;
  cursor: string;
  hover: string | null;
  // The level the session runs, when the cursor is on the model running it;
  // null before a session starts, when the cursor is already the pick.
  running: string | null;
  onMouseDown: (e: MouseEvent) => void;
  onHover: (effort: string | null) => void;
  onChoose: (effort: string) => void;
}) {
  const filledTo = steps.findIndex((s) => s.value === levelStep(cursor));
  const previewTo = hover ? steps.findIndex((s) => s.value === levelStep(hover)) : -1;
  const autoOffered = !!auto && allowed.has(auto.value);
  const onAuto = autoOffered && cursor === auto.value;
  const current = running ?? cursor;

  return (
    <div
      role="group"
      aria-label="Level"
      onMouseLeave={() => onHover(null)}
      className="mx-3 flex items-center gap-2"
    >
      {auto && (
        <button
          id={`${idPrefix}-${auto.value}`}
          type="button"
          role="menuitemradio"
          aria-checked={autoOffered && current === auto.value}
          disabled={!autoOffered}
          onMouseDown={onMouseDown}
          onMouseEnter={() => autoOffered && onHover(auto.value)}
          onClick={() => onChoose(auto.value)}
          className={`flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11.5px] transition-colors duration-75 disabled:cursor-default disabled:opacity-40 ${
            onAuto
              ? "border-[var(--accent-cyan)]/60 bg-[var(--accent-cyan)]/10 font-medium text-[var(--text-primary)]"
              : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          }`}
        >
          {autoOffered && running === auto.value && <span aria-hidden className={RUNNING_DOT} />}
          {auto.label}
        </button>
      )}
      <div
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
        className={`grid min-w-0 flex-1 gap-1 transition-opacity duration-100 ${onAuto ? "opacity-50" : ""}`}
      >
        {steps.map((level, i) => {
          const offered = allowed.has(level.value);
          const checked = offered && current === level.value;
          const bar =
            i <= filledTo
              ? "bg-[var(--accent-cyan)]"
              : i <= previewTo
                ? "bg-[var(--accent-cyan)]/35"
                : "bg-[var(--bg-active)]";
          return (
            <button
              key={level.value}
              id={`${idPrefix}-${level.value}`}
              type="button"
              role="menuitemradio"
              aria-checked={checked}
              aria-label={level.label}
              title={level.label}
              disabled={!offered}
              onMouseDown={onMouseDown}
              onMouseEnter={() => offered && onHover(level.value)}
              onClick={() => onChoose(level.value)}
              className="group flex min-w-0 flex-col gap-1.5 rounded-md px-0.5 pb-0.5 pt-1.5 disabled:cursor-default disabled:opacity-40"
            >
              <span aria-hidden className={`h-1.5 rounded-full transition-colors duration-75 ${bar}`} />
              <span
                className={`flex items-center justify-center gap-1 truncate text-[11px] leading-[14px] ${
                  i === filledTo
                    ? "font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]"
                }`}
              >
                {offered && running === level.value && <span aria-hidden className={RUNNING_DOT} />}
                {shortEffortLabel(level.value, level.label)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
