import { Check } from "lucide-react";

export function ImportMissingFolderRow({
  project,
  root,
  found,
  problem,
  busy,
  onChoose,
}: {
  project: string;
  root: string;
  found: boolean;
  problem: string | null;
  busy: boolean;
  onChoose: () => void;
}) {
  return (
    <li className="rounded-md bg-[var(--bg-active)] py-[3px] pl-2.5 pr-[5px]">
      <div className="flex min-h-[26px] items-center gap-2">
        <span className="shrink-0 font-mono text-[var(--text-primary)]">{project}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-[var(--text-muted)]" title={root}>
          {root}
        </span>
        {found ? (
          <span className="flex shrink-0 items-center gap-1 pr-1.5 text-[11.5px] text-[var(--accent-green-text)]">
            <Check size={13} strokeWidth={2.2} aria-hidden />
            Found
          </span>
        ) : (
          <button
            type="button"
            onClick={onChoose}
            disabled={busy}
            aria-label={`Choose folder for ${project}…`}
            className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-[3px] text-[11.5px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            Choose folder…
          </button>
        )}
      </div>
      {problem && (
        <p role="alert" className="pb-1 text-[11px] text-[var(--accent-red-text)]">
          {problem}
        </p>
      )}
    </li>
  );
}
