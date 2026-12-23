import type { TestFailure } from "../../../testReport";

interface TestFailureRowProps {
  failure: TestFailure;
  onOpen?: (failure: TestFailure) => void;
  full: boolean;
}

export function TestFailureRow({ failure, onOpen, full }: TestFailureRowProps) {
  const { name, file, line, message, tag } = failure;
  const place = file && (line ? `${file}:${line}` : file);
  const named = name === file;
  return (
    <li className="px-2.5 py-2">
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 select-text break-words text-[11.5px] font-medium leading-snug text-[var(--text-primary)]">
          {name}
        </span>
        {tag && <span className="ml-auto shrink-0 text-[10.5px] text-[var(--text-muted)]">{tag}</span>}
      </div>
      {place && onOpen && (
        <button
          type="button"
          onClick={() => onOpen(failure)}
          title={`Open ${place}`}
          className="mt-0.5 max-w-full truncate text-left font-mono text-[10.5px] text-[var(--accent-blue)] hover:underline"
        >
          {place}
        </button>
      )}
      {place && !onOpen && !named && (
        <div className="mt-0.5 select-text break-all font-mono text-[10.5px] text-[var(--text-muted)]">{place}</div>
      )}
      {message && (
        <pre
          className={`mt-1 select-text whitespace-pre-wrap break-words font-mono text-[10.5px] leading-relaxed text-[var(--text-secondary)] ${
            full ? "" : "line-clamp-4"
          }`}
        >
          {message}
        </pre>
      )}
    </li>
  );
}
