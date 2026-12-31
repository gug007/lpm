import { useEffect, useRef, type ReactNode } from "react";

// The launchpad's box for an action whose agent can't be handed a prompt: no
// field, only Start, which takes the keyboard so ↵ still starts it.
export function LaunchpadPlainStart({
  label,
  header,
  controls,
  blocked,
  focusRequest,
  fontSize,
  onStart,
}: {
  label: string;
  header: ReactNode;
  controls: ReactNode;
  // Why its agent can't start here.
  blocked?: ReactNode;
  focusRequest: number;
  // The note's text size, in px.
  fontSize: number;
  onStart: () => void;
}) {
  const start = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (focusRequest > 0) start.current?.focus();
  }, [focusRequest]);

  return (
    <div className="rounded-xl border border-[var(--composer-border)] bg-[var(--composer-surface)]">
      {header}
      <p style={{ fontSize }} className="px-3.5 py-2.5 text-[var(--text-muted)]">
        {label} can't take a prompt, so it starts as it is.
      </p>
      {blocked}
      <div className="flex items-center gap-1 px-2 pb-2">
        <span className="min-w-0 flex-1" />
        {controls}
        <button
          ref={start}
          type="button"
          onClick={onStart}
          disabled={!!blocked}
          className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--text-primary)] px-3 text-[12px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-40"
        >
          Start {label}
          <kbd className="font-sans text-[11px] opacity-85">↵</kbd>
        </button>
      </div>
    </div>
  );
}
