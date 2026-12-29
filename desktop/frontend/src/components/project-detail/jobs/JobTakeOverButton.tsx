import { TakeOverJobRun } from "../../../../bridge/commands";
import { useOpenRunTab } from "./useOpenRunTab";

interface JobTakeOverButtonProps {
  project: string;
  jobId: string;
  className: string;
}

// A running Claude automation takes no input, so taking it over ends the run
// and carries its conversation on in a terminal, in the folder it was working
// in. Watching it needs none of this: the run's own page streams it.
export function JobTakeOverButton({ project, jobId, className }: JobTakeOverButtonProps) {
  const { opening, open } = useOpenRunTab(() => TakeOverJobRun(project, jobId));

  return (
    <button
      type="button"
      onClick={open}
      disabled={opening}
      title="Stops this run and carries it on in a terminal"
      className={className}
    >
      {opening ? "Opening…" : "Take over in terminal"}
    </button>
  );
}
