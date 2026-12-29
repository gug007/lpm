import { useState } from "react";
import { RotateCw } from "lucide-react";

interface JobRunAgainButtonProps {
  // Why it can't run right now, if it can't.
  blocked?: string;
  // Settles once the new run is open, or was refused.
  onRunAgain: () => Promise<void>;
}

export function JobRunAgainButton({ blocked, onRunAgain }: JobRunAgainButtonProps) {
  const [starting, setStarting] = useState(false);

  const runAgain = async () => {
    setStarting(true);
    try {
      await onRunAgain();
    } finally {
      setStarting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void runAgain()}
      disabled={starting || blocked !== undefined}
      title={blocked}
      className="flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors enabled:hover:bg-[var(--bg-hover)] disabled:opacity-50"
    >
      <RotateCw size={12} />
      Run again
    </button>
  );
}
