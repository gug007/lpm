import { PALETTE_SCOPES, type PaletteScope } from "../../palette/types";

export function PaletteScopes({ scope, onPick }: { scope: PaletteScope; onPick: (scope: PaletteScope) => void }) {
  return (
    <div role="tablist" aria-label="What to search" className="flex flex-wrap gap-1 px-3 pb-2">
      {PALETTE_SCOPES.map((s) => (
        <button
          key={s.id}
          type="button"
          role="tab"
          aria-selected={s.id === scope}
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(s.id)}
          className={`h-6 rounded-md px-2 text-[11px] font-medium transition-colors ${
            s.id === scope
              ? "bg-[var(--accent-blue)]/15 text-[var(--accent-blue)]"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
          }`}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
