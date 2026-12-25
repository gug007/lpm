import { commandLog } from "../../../jobCommandLog";
import { JobLogBox } from "./JobLogBox";
import { useJobLiveText } from "./useJobLiveText";

// What a running command has printed so far, as its finished run will show it.
export function JobLiveLog({
  project,
  jobId,
  running,
  onGrow,
}: {
  project: string;
  jobId: string;
  running: boolean;
  onGrow?: () => void;
}) {
  const { text, waiting } = useJobLiveText(project, jobId, running, onGrow, commandLog);
  if (!running) return null;
  if (text) return <JobLogBox text={text} />;
  return waiting ? <p className="text-[12.5px] text-[var(--text-muted)]">No output yet.</p> : null;
}
