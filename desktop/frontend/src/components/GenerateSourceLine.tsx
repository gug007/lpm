import type { GenerateSource } from "../generate";

// Which image a request changes, and what becomes of it.
export function GenerateSourceLine({ source }: { source: GenerateSource }) {
  return (
    <p
      className={`break-words text-[11px] ${
        source.replaced ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"
      }`}
    >
      From{" "}
      <span className={`font-mono ${source.replaced ? "" : "text-[var(--text-secondary)]"}`}>{source.shown}</span>
      {source.replaced ? ", which the new image replaces" : ", which stays as it is"}
    </p>
  );
}
