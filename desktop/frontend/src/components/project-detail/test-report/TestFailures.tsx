import type { TestFailure } from "../../../testReport";
import { TestFailureRow } from "./TestFailureRow";

interface TestFailuresProps {
  failures: TestFailure[];
  note?: string;
  // Opens a failure's file; none where the run has no project to look in.
  onOpen?: (failure: TestFailure) => void;
  // Messages in full rather than their first lines.
  full: boolean;
  className: string;
}

export function TestFailures({ failures, note, onOpen, full, className }: TestFailuresProps) {
  return (
    <div role="tabpanel" className={className}>
      <ul className="divide-y divide-[var(--border)]">
        {failures.map((failure, i) => (
          <TestFailureRow key={i} failure={failure} onOpen={onOpen} full={full} />
        ))}
      </ul>
      {note && <p className="px-2.5 pb-2 pt-1 text-[11px] text-[var(--text-muted)]">{note}</p>}
    </div>
  );
}
