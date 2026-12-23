import type { TestPass } from "../../../testReport";

interface TestPassesProps {
  passes: TestPass[];
  note?: string;
  className: string;
}

export function TestPasses({ passes, note, className }: TestPassesProps) {
  return (
    <div role="tabpanel" className={className}>
      <ul className="select-text px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
        {passes.map((pass, i) => (
          <li key={i} className="flex items-baseline gap-2">
            <span className="min-w-0 break-words">{pass.name}</span>
            {pass.count !== undefined && (
              <span className="ml-auto shrink-0 tabular-nums text-[var(--text-muted)]">{pass.count}</span>
            )}
          </li>
        ))}
      </ul>
      {note && <p className="px-2.5 pb-2 text-[11px] text-[var(--text-muted)]">{note}</p>}
    </div>
  );
}
