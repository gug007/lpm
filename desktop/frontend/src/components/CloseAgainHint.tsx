import { chordLabel } from "../keys";

export function CloseAgainHint() {
  return (
    <p className="mt-3 text-xs text-[var(--text-muted)]">
      {chordLabel({ key: "w", meta: true })} again closes it now.
    </p>
  );
}
