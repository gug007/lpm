import { Terminal } from "lucide-react";
import { ContinueJobRun } from "../../../../bridge/commands";
import { useOpenRunTab } from "./useOpenRunTab";

interface JobContinueButtonProps {
  project: string;
  jobId: string;
  // An entry of the conversation to go on with.
  at: number;
}

// A finished Claude run's conversation, picked up in a terminal where the run
// worked. The run and what it said stay in the list.
export function JobContinueButton({ project, jobId, at }: JobContinueButtonProps) {
  const { opening, open } = useOpenRunTab(() => ContinueJobRun(project, jobId, at));

  return (
    <button
      type="button"
      onClick={open}
      disabled={opening}
      title="Opens this conversation in a terminal, in the folder the run worked in"
      className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors enabled:hover:bg-[var(--bg-hover)] enabled:hover:text-[var(--text-primary)] disabled:opacity-50"
    >
      <Terminal size={13} />
      {opening ? "Opening…" : "Continue in terminal"}
    </button>
  );
}
